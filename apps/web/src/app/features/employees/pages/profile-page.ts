import { DatePipe } from '@angular/common';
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
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { EmptyState } from '@app/shared/components/empty-state';
import { StatusChip, type StatusTone } from '@app/shared/components/status-chip';
import { ChangeValue } from '@app/features/employees/components/change-value';
import { EmployeeDocuments } from '@app/features/employees/components/employee-documents';
import {
  ProfileChangeDialog,
  type ProfileChangeDialogData,
} from '@app/features/employees/components/profile-change-dialog';
import type { OwnProfile } from '@app/features/employees/models/employee';
import { DocumentsSection } from '@app/features/employees/services/documents-section';
import {
  type ProfileChangeRequest,
  REQUEST_STATUS_TONE,
} from '@app/features/employees/models/profile-change-request';

type ProfileState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'loaded'; readonly profile: OwnProfile }
  | { readonly kind: 'none' }
  | { readonly kind: 'failed'; readonly errorKey: string };

/** The latest requests; older ones are rarely needed. */
const REQUEST_PAGE_SIZE = 20;

/**
 * "Hồ sơ của tôi" (BRD 4.1): the user's own profile and documents; they ask HR to change their
 * personal details and follow their requests (AC-4.05).
 */
@Component({
  selector: 'app-profile-page',
  imports: [
    ChangeValue,
    DatePipe,
    EmployeeDocuments,
    EmptyState,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    StatusChip,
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

  protected readonly requests = toSignal(
    toObservable(this.version).pipe(
      switchMap(() =>
        loadList<ProfileChangeRequest>(
          this.api.getPage('/me/profile-change-requests', {
            query: { page: 1, pageSize: REQUEST_PAGE_SIZE },
          }),
        ),
      ),
      keepRowsWhileLoading<ProfileChangeRequest>(),
    ),
    { initialValue: { kind: 'loading' } satisfies ListState<ProfileChangeRequest> },
  );

  protected readonly hasPending = computed(() => {
    const requests = this.requests();
    return requests.kind === 'loaded' && requests.items.some(({ status }) => status === 'PENDING');
  });

  protected getTone(request: ProfileChangeRequest): StatusTone {
    return REQUEST_STATUS_TONE[request.status];
  }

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
