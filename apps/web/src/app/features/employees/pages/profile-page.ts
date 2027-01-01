import { REQUEST_STATUSES } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { Observable, catchError, filter, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { ApiError, getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { AuthService } from '@app/core/auth/auth.service';
import { hasHrPermissions } from '@app/core/auth/role';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { DepartmentsStore } from '@app/shared/services/departments-store';
import { PositionsStore } from '@app/shared/services/positions-store';
import { ShiftsStore } from '@app/shared/services/shifts-store';
import { EmployeeContracts } from '@app/features/employees/components/employee-contracts';
import { ProposedContract } from '@app/features/employees/components/proposed-contract';
import { ProposedTaxInsurance } from '@app/features/employees/components/proposed-tax-insurance';
import { ProposedDocuments } from '@app/features/employees/components/proposed-documents';
import { EmployeeTaxInsurance } from '@app/features/employees/components/employee-tax-insurance';
import { EmployeeDocuments } from '@app/features/employees/components/employee-documents';
import {
  ProfileChangeDialog,
  type ProfileChangeDialogData,
  type ProfileChangeOutcome,
  type WorkChoices,
} from '@app/features/employees/components/profile-change-dialog';
import { ProfileValue } from '@app/features/employees/components/profile-value';
import type { Employee, ProfileChangeField } from '@app/features/employees/models/employee';
import { ContractsStore } from '@app/features/employees/services/contracts-store';
import { DocumentsSection } from '@app/features/employees/services/documents-section';
import type {
  ProfileChangeRequest,
  ProposedDocument,
} from '@app/features/employees/models/profile-change-request';
import { DocumentsStore } from '@app/features/employees/services/documents-store';

const OUTCOME_KEYS: Readonly<Record<ProfileChangeOutcome, string>> = {
  saved: 'employees.form.saved',
  submitted: 'employees.profile.submitted',
  savedAndSubmitted: 'employees.profile.savedAndSubmitted',
};

type ProfileState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly profile: Employee }
  | { readonly kind: 'none' }
  | { readonly kind: 'failed'; readonly errorKey: string };

@Component({
  selector: 'app-profile-page',
  imports: [
    EmployeeContracts,
    EmployeeDocuments,
    EmployeeTaxInsurance,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    ProfileValue,
    ProposedContract,
    ProposedDocuments,
    ProposedTaxInsurance,
    TranslatePipe,
  ],
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.scss',
  providers: [DocumentsSection],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contractsStore = inject(ContractsStore);
  private readonly documentsStore = inject(DocumentsStore);
  private readonly departments = inject(DepartmentsStore);
  private readonly positions = inject(PositionsStore);
  private readonly shifts = inject(ShiftsStore);
  protected readonly isHr = hasHrPermissions(inject(AuthService).user()?.role);
  protected readonly documents = inject(DocumentsSection);

  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  private readonly version = signal(0);

  protected readonly state = toSignal(
    toObservable(this.version).pipe(switchMap(() => this.loadProfile())),
    { initialValue: { kind: 'loading' } satisfies ProfileState },
  );

  protected readonly pending = toSignal(
    toObservable(this.version).pipe(switchMap(() => this.loadPending())),
    { initialValue: null },
  );

  protected readonly proposedValues = computed(
    () =>
      new Map<ProfileChangeField, string | null>(
        (this.pending()?.changes ?? []).map(({ field, proposedValue }) => [field, proposedValue]),
      ),
  );

  /** A shift is no field of the profile, so it shows only while a change waits. */
  protected readonly pendingShift = computed(() =>
    this.pending()?.changes.find(({ field }) => field === 'shiftId'),
  );

  constructor() {
    this.documents.requested.pipe(takeUntilDestroyed()).subscribe(() => {
      this.reload();
    });
  }

  protected requestChange(profile: Employee): void {
    this.errorKey.set(null);
    this.loadWorkChoices()
      .pipe(
        switchMap((work) =>
          this.dialog
            .open<ProfileChangeDialog, ProfileChangeDialogData, ProfileChangeOutcome>(
              ProfileChangeDialog,
              createDialogConfig<ProfileChangeDialogData>(
                { profile, work, hasPending: this.pending() !== null },
                this.injector,
              ),
            )
            .afterClosed(),
        ),
        filter((outcome) => outcome !== undefined),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (outcome) => {
          this.notifier.show(OUTCOME_KEYS[outcome]);
          this.reload();
        },
        error: (error: unknown) => {
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  protected downloadProposed(request: ProfileChangeRequest, document: ProposedDocument): void {
    this.download(this.documentsStore.downloadProposed('owner', request.id, document.id));
  }

  protected downloadProposedSignedCopy(request: ProfileChangeRequest): void {
    this.download(this.contractsStore.downloadProposedSignedCopy('owner', request.id));
  }

  protected cancel(request: ProfileChangeRequest): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'employees.profile.cancelTitle',
            message: 'employees.profile.cancelConfirm',
            confirm: 'employees.profile.cancelRequest',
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
          return this.api.post('/me/profile-change-requests/{id}/cancel', null, {
            path: { id: request.id },
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('employees.profile.cancelled');
          this.reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  private download(opened: Observable<void>): void {
    this.busy.set(true);
    this.errorKey.set(null);
    opened.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.busy.set(false);
      },
      error: (error: unknown) => {
        this.busy.set(false);
        this.errorKey.set(getErrorKey(error));
      },
    });
  }

  private loadWorkChoices(): Observable<WorkChoices | null> {
    if (!this.isHr) {
      return of(null);
    }
    return forkJoin([this.departments.load(), this.positions.load(), this.shifts.load()]).pipe(
      map(() => ({
        departments: this.departments.items(),
        positions: this.positions.items(),
        shifts: this.shifts.items(),
        today: getCompanyToday(),
      })),
    );
  }

  protected reload(): void {
    this.version.update((version) => version + 1);
  }

  private loadPending(): Observable<ProfileChangeRequest | null> {
    return this.api
      .getPage('/me/profile-change-requests', {
        query: { page: 1, pageSize: 1, status: [REQUEST_STATUSES.PENDING] },
      })
      .pipe(
        map(({ items }) => items[0] ?? null),
        catchError((error: unknown) => {
          this.errorKey.set(getErrorKey(error));
          return of(null);
        }),
      );
  }

  private loadProfile(): Observable<ProfileState> {
    return this.api.get('/me/profile').pipe(
      tap(() => {
        this.documents.setSource({ kind: 'own' });
      }),
      map((profile): ProfileState => ({ kind: 'loaded', profile })),
      catchError((error: unknown) =>
        of<ProfileState>(
          // Admin, and a user whose account has no profile.
          error instanceof ApiError && error.status === 404
            ? { kind: 'none' }
            : { kind: 'failed', errorKey: getErrorKey(error) },
        ),
      ),
    );
  }
}
