import { EMPLOYEE_STATUSES, CONTRACT_TYPES, GENDERS } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
  Injector,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import { filter, forkJoin, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { Breadcrumb } from '@app/shared/components/breadcrumb';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import { ROLES } from '@app/core/auth/role';
import { getErrorKey } from '@app/core/api/api-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { email, required } from '@app/shared/validators';
import { EmployeeDocuments } from '@app/features/employees/components/employee-documents';
import { EmployeeLeaveBalance } from '@app/features/employees/components/employee-leave-balance';
import { EmployeeShifts } from '@app/features/employees/components/employee-shifts';
import {
  IdentityBankFields,
  createIdentityBankGroup,
  readIdentityBank,
  writeIdentityBank,
} from '@app/features/employees/components/identity-bank-fields';
import {
  ResignDialog,
  type ResignDialogData,
} from '@app/features/employees/components/resign-dialog';
import {
  EMPLOYEE_CODE_PATTERN,
  EMPLOYEE_STATUS_TONE,
  type ContractType,
  type Employee,
  type Gender,
  PHONE_PATTERN,
  type SaveEmployee,
} from '@app/features/employees/models/employee';
import { DepartmentsStore } from '@app/shared/services/departments-store';
import { DocumentsSection } from '@app/features/employees/services/documents-section';
import { PositionsStore } from '@app/shared/services/positions-store';
import { ShiftSection } from '@app/features/employees/services/shift-section';
import { ShiftsStore } from '@app/shared/services/shifts-store';

@Component({
  selector: 'app-employee-form-page',
  imports: [
    Breadcrumb,
    EmployeeLeaveBalance,
    EmployeeShifts,
    Busy,
    ServerError,
    EmployeeDocuments,
    IdentityBankFields,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    StatusChip,
    TranslatePipe,
  ],
  templateUrl: './employee-form-page.html',
  styleUrl: './employee-form-page.scss',
  providers: [DocumentsSection, ShiftSection],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeFormPage implements OnInit {
  private readonly api = inject(ApiClient);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly departments = inject(DepartmentsStore);
  protected readonly positions = inject(PositionsStore);
  protected readonly documents = inject(DocumentsSection);
  protected readonly shifts = inject(ShiftsStore);
  protected readonly shiftSection = inject(ShiftSection);

  readonly id = input<string>();

  protected readonly contractTypes = Object.values(CONTRACT_TYPES);
  protected readonly probation = CONTRACT_TYPES.PROBATION;
  protected readonly genders = Object.values(GENDERS);
  protected readonly employee = signal<Employee | null>(null);
  protected readonly busy = signal(false);
  protected readonly saving = signal(false);
  protected readonly loadErrorKey = signal<string | null>(null);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly isNew = computed(() => this.id() === undefined);
  protected readonly isResigned = computed(
    () => this.employee()?.status === EMPLOYEE_STATUSES.RESIGNED,
  );
  protected readonly isReadOnly = computed(
    () => this.isResigned() || this.employee()?.canEdit === false,
  );
  /** Why the profile is read-only for this user. */
  protected readonly notEditableKey = computed(() => {
    const employee = this.employee();
    if (employee === null || employee.canEdit) {
      return null;
    }
    return employee.isOwnProfile
      ? 'employees.form.ownProfile'
      : `employees.form.notEditable.${employee.account?.role === ROLES.MANAGER ? ROLES.MANAGER : ROLES.HR}`;
  });

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    code: ['', [required, Validators.pattern(EMPLOYEE_CODE_PATTERN)]],
    fullName: ['', [required, Validators.maxLength(100)]],
    workEmail: ['', [required, email, Validators.maxLength(254)]],
    dateOfBirth: this.formBuilder.control<Date | null>(null),
    gender: this.formBuilder.control<Gender | ''>('', required),
    phone: ['', Validators.pattern(PHONE_PATTERN)],
    address: ['', Validators.maxLength(255)],
    departmentId: ['', required],
    positionId: ['', required],
    startDate: this.formBuilder.control<Date | null>(null, required),
    contractType: this.formBuilder.control<ContractType | ''>('', required),
    officialStartDate: this.formBuilder.control<Date | null>(null),
    shiftId: ['', required],
    identityBank: createIdentityBankGroup(this.formBuilder),
  });

  ngOnInit(): void {
    forkJoin([this.departments.load(), this.positions.load(), this.shifts.load()])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        error: (error: unknown) => {
          this.loadErrorKey.set(getErrorKey(error));
        },
      });
    const id = this.id();
    if (id !== undefined) {
      this.busy.set(true);
      this.api
        .get('/employees/{id}', { path: { id } })
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (employee) => {
            this.show(employee);
            this.busy.set(false);
          },
          error: (error: unknown) => {
            this.loadErrorKey.set(getErrorKey(error));
            this.busy.set(false);
          },
        });
    }
  }

  protected getStatusTone(status: Employee['status']): StatusTone {
    return EMPLOYEE_STATUS_TONE[status];
  }

  protected save(): void {
    if (this.form.invalid || this.busy() || this.isReadOnly()) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const body: Omit<SaveEmployee, 'shiftId'> = {
      code: value.code.trim(),
      fullName: value.fullName.trim(),
      workEmail: value.workEmail.trim().toLowerCase(),
      dateOfBirth: value.dateOfBirth === null ? null : toDay(value.dateOfBirth),
      gender: value.gender === '' ? GENDERS.MALE : value.gender,
      phone: value.phone.trim() === '' ? null : value.phone.trim(),
      address: value.address.trim() === '' ? null : value.address.trim(),
      departmentId: value.departmentId,
      positionId: value.positionId,
      startDate: value.startDate === null ? '' : toDay(value.startDate),
      contractType: value.contractType === '' ? CONTRACT_TYPES.PROBATION : value.contractType,
      officialStartDate: this.readOfficialStart(value.contractType, value.officialStartDate),
      ...readIdentityBank(value.identityBank),
    };
    const id = this.id();
    this.busy.set(true);
    this.saving.set(true);
    const request =
      id === undefined
        ? this.api.post('/employees', { ...body, shiftId: value.shiftId })
        : this.api.patch('/employees/{id}', body, { path: { id } });
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (employee) => {
        this.busy.set(false);
        this.saving.set(false);
        this.notify('employees.form.saved');
        if (id === undefined) {
          void this.router.navigate(['/employees', employee.id], { replaceUrl: true });
        } else {
          this.show(employee);
        }
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.saving.set(false);
        this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.fields.' });
      },
    });
  }

  protected resign(): void {
    const employee = this.employee();
    if (employee === null) {
      return;
    }
    this.dialog
      .open<ResignDialog, ResignDialogData, Employee>(
        ResignDialog,
        createDialogConfig(
          {
            fullName: employee.fullName,
            save: (lastWorkingDay) =>
              this.api.post(
                '/employees/{id}/resign',
                { lastWorkingDay },
                { path: { id: employee.id } },
              ),
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((updated) => updated !== undefined),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((updated) => {
        this.show(updated);
        this.notify('employees.resign.done');
      });
  }

  protected remove(): void {
    const employee = this.employee();
    if (employee === null) {
      return;
    }
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.form.deleteTitle',
            message: 'employees.form.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { name: employee.fullName },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return this.api.delete('/employees/{id}', { path: { id: employee.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.notify('employees.form.deleted');
          void this.router.navigate(['/employees']);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error);
        },
      });
  }

  private show(employee: Employee): void {
    if (this.employee()?.id !== employee.id) {
      this.documents.setSource({ kind: 'employee', employeeId: employee.id });
      this.shiftSection.setEmployee(employee);
    }
    this.employee.set(employee);
    this.form.setValue({
      code: employee.code,
      fullName: employee.fullName,
      workEmail: employee.workEmail,
      dateOfBirth: employee.dateOfBirth === null ? null : fromDay(employee.dateOfBirth),
      gender: employee.gender ?? '',
      phone: employee.phone ?? '',
      address: employee.address ?? '',
      departmentId: employee.departmentId,
      positionId: employee.positionId,
      startDate: fromDay(employee.startDate),
      contractType: employee.contractType,
      officialStartDate:
        employee.officialStartDate === null ? null : fromDay(employee.officialStartDate),
      shiftId: '',
      identityBank: writeIdentityBank(employee),
    });
    if (this.isReadOnly()) {
      this.form.disable();
    } else {
      this.form.enable();
    }
    this.form.controls.shiftId.disable();
  }

  /**
   * None on probation. Left empty, a new profile starts officially on its start date; an
   * existing one keeps no date until HR enters it.
   */
  private readOfficialStart(
    contractType: ContractType | '',
    date: Date | null,
  ): string | null | undefined {
    if (contractType === CONTRACT_TYPES.PROBATION || contractType === '') return null;
    if (date !== null) return toDay(date);
    return this.isNew() ? undefined : null;
  }

  private notify(key: string): void {
    this.notifier.show(key);
  }
}
