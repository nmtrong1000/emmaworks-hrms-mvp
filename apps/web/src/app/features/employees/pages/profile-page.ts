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
import { Observable, catchError, filter, map, of, switchMap, tap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { ApiError, getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmployeeDocuments } from '@app/features/employees/components/employee-documents';
import {
  ProfileChangeDialog,
  type ProfileChangeDialogData,
} from '@app/features/employees/components/profile-change-dialog';
import { ProfileValue } from '@app/features/employees/components/profile-value';
import type { OwnProfile, PersonalField } from '@app/features/employees/models/employee';
import { DocumentsSection } from '@app/features/employees/services/documents-section';
import type { ProfileChangeRequest } from '@app/features/employees/models/profile-change-request';

type ProfileState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly profile: OwnProfile }
  | { readonly kind: 'none' }
  | { readonly kind: 'failed'; readonly errorKey: string };

/**
 * "Hồ sơ của tôi" (BRD 4.1): the user's own profile and documents; they ask HR to change their
 * personal details, see the pending change next to each value and can cancel it (AC-4.05).
 */
@Component({
  selector: 'app-profile-page',
  imports: [
    EmployeeDocuments,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    ProfileValue,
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
  protected readonly documents = inject(DocumentsSection);

  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  private readonly version = signal(0);

  protected readonly state = toSignal(
    toObservable(this.version).pipe(switchMap(() => this.loadProfile())),
    { initialValue: { kind: 'loading' } satisfies ProfileState },
  );

  /** The pending change request; an employee has at most one. */
  protected readonly pending = toSignal(
    toObservable(this.version).pipe(switchMap(() => this.loadPending())),
    { initialValue: null },
  );

  /** The proposed value of each field in the pending request. */
  protected readonly proposedValues = computed(
    () =>
      new Map<PersonalField, string | null>(
        (this.pending()?.changes ?? []).map(({ field, proposedValue }) => [field, proposedValue]),
      ),
  );

  protected requestChange(profile: OwnProfile): void {
    const config = createDialogConfig<ProfileChangeDialogData>({ profile }, this.injector);
    config.width = '760px';
    config.maxWidth = '96vw';
    this.dialog
      .open<ProfileChangeDialog, ProfileChangeDialogData, ProfileChangeRequest>(
        ProfileChangeDialog,
        config,
      )
      .afterClosed()
      .pipe(
        filter((request) => request !== undefined),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('employees.profile.submitted', 3000);
        this.reload();
      });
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
          this.notifier.show('employees.profile.cancelled', 3000);
          this.reload();
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorKey.set(getErrorKey(error));
        },
      });
  }

  private reload(): void {
    this.version.update((version) => version + 1);
  }

  private loadPending(): Observable<ProfileChangeRequest | null> {
    return this.api
      .getPage('/me/profile-change-requests', {
        query: { page: 1, pageSize: 1, status: 'PENDING' },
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
      tap((profile) => {
        // The only active HR user manages their own documents through HR's routes.
        this.documents.setSource(
          profile.canManageDocuments
            ? { kind: 'employee', employeeId: profile.id }
            : { kind: 'own' },
        );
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
