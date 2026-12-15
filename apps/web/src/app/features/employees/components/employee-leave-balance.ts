import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, catchError, map, of, scan, startWith, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import type { components } from '@app/core/api/schema';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { LanguageService } from '@app/core/i18n/language';
import { Notifier } from '@app/core/ui/notifier';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';
import type { Employee } from '@app/features/employees/models/employee';

type LeaveBalance = components['schemas']['LeaveBalanceDto'];

type BalanceState =
  | { readonly kind: 'loading' }
  /** `isLoading`: loading again after a change; the figures shown stay until it arrives. */
  | { readonly kind: 'loaded'; readonly value: LeaveBalance; readonly isLoading: boolean }
  | { readonly kind: 'failed'; readonly errorKey: string };

const INITIAL_BALANCESTATE: BalanceState = { kind: 'loading' };

/** Half days as "7", "7.5" or "7,5". */
const HALF_DAYS_PATTERN = /^\d{1,3}([.,][05])?$/;

let nextId = 0;

/**
 * The "Phép năm" section of a profile for HR: this year's annual leave as a sum, granted plus
 * carried over minus used and pending, equal to what is left. Until the employee sends a first
 * leave request, HR enters or corrects the opening balance from the section head.
 */
@Component({
  selector: 'app-employee-leave-balance',
  imports: [
    Busy,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressBarModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <section class="form-card balance-card" [attr.aria-labelledby]="headingId">
      @let current = state();
      @if (current.kind === 'loading' || (current.kind === 'loaded' && current.isLoading)) {
        <mat-progress-bar class="balance-progress" mode="indeterminate" />
      }
      <div class="head">
        <h2 class="form-title" [id]="headingId">
          {{ 'employees.leaveBalance.title' | translate: { year: year } }}
        </h2>
        @if (current.kind === 'loaded' && canManage() && current.value.openingBalanceEditable) {
          @if (!editing()) {
            <button mat-button type="button" (click)="openOpening(current.value)">
              {{
                (current.value.openingBalance
                  ? 'employees.leaveBalance.editOpening'
                  : 'employees.leaveBalance.enterOpening'
                ) | translate
              }}
            </button>
          }
        }
      </div>
      <div class="balance-body">
        @if (current.kind === 'failed') {
          <p class="page-notice error" role="alert">{{ current.errorKey | translate }}</p>
        } @else if (current.kind === 'loaded') {
          @let value = current.value;
          @if (value.status === 'NOT_CALCULATED' && !value.openingBalance) {
            <p class="muted not-calculated">
              {{
                (employee().contractType === 'PROBATION'
                  ? 'employees.leaveBalance.onProbation'
                  : 'employees.leaveBalance.notCalculated'
                ) | translate
              }}
            </p>
          } @else {
            <!-- What is left, worked out term by term: granted (+ carried over) − used − pending. -->
            <dl class="sum">
              <div class="term">
                <dt>
                  {{
                    (value.openingBalance
                      ? 'employees.leaveBalance.opening'
                      : 'employees.leaveBalance.entitled'
                    ) | translate
                  }}
                </dt>
                <dd>{{ days(value.entitledDays) }}</dd>
              </div>
              @if (!value.openingBalance) {
                <div class="term" data-sign="+">
                  <dt>{{ 'employees.leaveBalance.carriedOver' | translate }}</dt>
                  <dd>{{ days(value.carriedOverDays) }}</dd>
                </div>
              }
              <div class="term" data-sign="−">
                <dt>{{ 'employees.leaveBalance.used' | translate }}</dt>
                <dd>{{ days(value.usedDays) }}</dd>
              </div>
              <div class="term" data-sign="−">
                <dt>{{ 'employees.leaveBalance.pending' | translate }}</dt>
                <dd>{{ days(value.pendingDays) }}</dd>
              </div>
              <div class="term result" data-sign="=">
                <dt>{{ 'employees.leaveBalance.available' | translate }}</dt>
                <dd>
                  {{
                    'employees.leaveBalance.days' | translate: { days: days(value.availableDays) }
                  }}
                </dd>
              </div>
            </dl>
          }
          @if (value.asOf !== null) {
            <p class="muted note">
              {{ 'employees.leaveBalance.asOf' | translate: { date: value.asOf } }}
            </p>
          }
          @if (editing() && canManage() && value.openingBalanceEditable) {
            <div class="opening-panel">
              <form class="opening" [formGroup]="form" (ngSubmit)="saveOpening()">
                <mat-form-field subscriptSizing="fixed">
                  <mat-label>{{ 'employees.leaveBalance.opening' | translate }}</mat-label>
                  <input matInput inputmode="decimal" formControlName="openingDays" />
                  <span matTextSuffix>{{ 'employees.leaveBalance.daysUnit' | translate }}</span>
                  @if (form.controls.openingDays.hasError('required')) {
                    <mat-error>{{ 'validation.required' | translate }}</mat-error>
                  } @else if (form.controls.openingDays.hasError('pattern')) {
                    <mat-error>{{ 'employees.leaveBalance.halfDays' | translate }}</mat-error>
                  }
                  <mat-error [appServerError]="form.controls.openingDays" />
                </mat-form-field>
                <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
                  {{ 'common.actions.save' | translate }}
                </button>
                <button mat-button type="button" [disabled]="busy()" (click)="editing.set(false)">
                  {{ 'common.actions.cancel' | translate }}
                </button>
              </form>
              <p class="muted note">{{ 'employees.leaveBalance.openingHint' | translate }}</p>
            </div>
          }
        }
      </div>
    </section>
  `,
  styleUrl: './employee-leave-balance.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeLeaveBalance {
  /** The saved profile; the balance loads again when it changes, as after HR saves it. */
  readonly employee = input.required<Employee>();
  /** False on HR's own profile while another active HR user manages it. */
  readonly canManage = input(true);

  private readonly api = inject(ApiClient);
  private readonly language = inject(LanguageService);
  private readonly notifier = inject(Notifier);
  private readonly errorToast = inject(FormErrorToast);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly headingId = `employee-leave-balance-${nextId++}`;
  protected readonly year = Number(getCompanyToday().slice(0, 4));
  protected readonly busy = signal(false);
  /** The opening balance field is open. */
  protected readonly editing = signal(false);
  private readonly version = signal(0);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    openingDays: ['', [required, Validators.pattern(HALF_DAYS_PATTERN)]],
  });

  protected readonly state = toSignal(
    toObservable(computed(() => ({ employee: this.employee(), version: this.version() }))).pipe(
      switchMap(({ employee }) => this.load(employee.id)),
      // Keep the shown figures while they load again, so the card does not jump.
      scan(
        (shown: BalanceState, next): BalanceState =>
          next.kind === 'loading' && shown.kind === 'loaded' ? { ...shown, isLoading: true } : next,
        INITIAL_BALANCESTATE,
      ),
    ),
    { initialValue: INITIAL_BALANCESTATE },
  );

  /** Opens the opening balance field, filled with the one saved if any. */
  protected openOpening(balance: LeaveBalance): void {
    this.form.reset({ openingDays: balance.openingBalance ? this.days(balance.entitledDays) : '' });
    this.editing.set(true);
  }

  protected days(value: string): string {
    return this.language.current() === 'vi' ? value.replace('.', ',') : value;
  }

  protected saveOpening(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.api
      .patch(
        '/employees/{employeeId}/leave-balances/{year}',
        { openingDays: this.form.controls.openingDays.value.trim().replace(',', '.') },
        { path: { employeeId: this.employee().id, year: this.year } },
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.editing.set(false);
          this.notifier.show('employees.leaveBalance.saved', 3000);
          this.version.update((value) => value + 1);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, {
            form: this.form,
            labelPrefix: 'employees.leaveBalance.',
          });
        },
      });
  }

  private load(employeeId: string): Observable<BalanceState> {
    return this.api
      .get('/employees/{employeeId}/leave-balances/{year}', {
        path: { employeeId, year: this.year },
      })
      .pipe(
        map((value): BalanceState => ({ kind: 'loaded', value, isLoading: false })),
        catchError((error: unknown) =>
          of<BalanceState>({ kind: 'failed', errorKey: getErrorKey(error) }),
        ),
        startWith<BalanceState>({ kind: 'loading' }),
      );
  }
}
