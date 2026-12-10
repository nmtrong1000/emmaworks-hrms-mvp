import { DestroyRef, Injectable, Injector, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatDialog } from '@angular/material/dialog';
import { filter, map, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type ListState, loadList } from '@app/core/api/list-state';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import {
  AssignShiftDialog,
  type AssignShiftDialogData,
} from '@app/features/employees/components/assign-shift-dialog';
import type { ShiftAssignment } from '@app/features/employees/models/shift';
import { ShiftsStore } from './shifts-store';

/** An employee has a handful of shifts over the years; one page holds them all. */
const PAGE_SIZE = 100;

interface Employee {
  readonly id: string;
  readonly fullName: string;
}

/**
 * State and actions of the shift section of a profile (AC-5.03): provide it in the page's
 * `providers` and set the employee once the profile is known.
 */
@Injectable()
export class ShiftSection {
  private readonly api = inject(ApiClient);
  private readonly shifts = inject(ShiftsStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  private readonly request = signal<{ employee: Employee; version: number } | null>(null);
  readonly busy = signal(false);
  readonly errorKey = signal<string | null>(null);
  /** Today in Asia/Ho_Chi_Minh: shifts from a later day have not started. */
  readonly today = signal(getCompanyToday());

  readonly state = toSignal(
    toObservable(this.request).pipe(
      filter((request) => request !== null),
      switchMap(({ employee }) =>
        loadList<ShiftAssignment>(
          this.api.getPage('/employees/{id}/shift-assignments', {
            path: { id: employee.id },
            query: { pageSize: PAGE_SIZE },
          }),
        ),
      ),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<ShiftAssignment> },
  );

  /** Loads the shifts of this employee; again when it is set again. */
  setEmployee(employee: Employee): void {
    this.request.update((current) => ({ employee, version: (current?.version ?? 0) + 1 }));
  }

  change(): void {
    const employee = this.request()?.employee;
    if (employee === undefined) {
      return;
    }
    this.errorKey.set(null);
    this.shifts
      .load()
      .pipe(
        switchMap(() =>
          this.dialog
            .open<AssignShiftDialog, AssignShiftDialogData, true>(
              AssignShiftDialog,
              createDialogConfig(
                {
                  fullName: employee.fullName,
                  shifts: this.shifts.items(),
                  today: this.today(),
                  save: (shiftId, effectiveFrom) =>
                    this.api.post(
                      '/employees/{id}/shift-assignments',
                      { shiftId, effectiveFrom },
                      { path: { id: employee.id } },
                    ),
                },
                this.injector,
              ),
            )
            .afterClosed(),
        ),
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.notifier.show('employees.employeeShifts.saved', 3000);
          this.reload();
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  delete(assignment: ShiftAssignment): void {
    const employee = this.request()?.employee;
    if (employee === undefined) {
      return;
    }
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.employeeShifts.deleteTitle',
            message: 'employees.employeeShifts.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: assignment.shiftName, date: assignment.effectiveFrom },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          this.errorKey.set(null);
          return this.api
            .delete('/employees/{id}/shift-assignments/{assignmentId}', {
              path: { id: employee.id, assignmentId: assignment.id },
            })
            .pipe(map(() => undefined));
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('employees.employeeShifts.deleted', 3000);
          this.reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  private reload(): void {
    const request = this.request();
    if (request !== null) {
      this.setEmployee(request.employee);
    }
  }
}
