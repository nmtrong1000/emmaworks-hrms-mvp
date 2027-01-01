import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { MoneyPipe } from '@app/core/i18n/money';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import type { SaveTaxInsurance, TaxInsurance } from '@app/features/employees/models/tax-insurance';
import {
  TaxInsuranceDialog,
  type TaxInsuranceDialogData,
} from '@app/features/employees/components/tax-insurance-dialog';

export type TaxInsuranceSource =
  | { readonly kind: 'employee'; readonly employeeId: string }
  /** One's own changes by a request. */
  | { readonly kind: 'own'; readonly canRequest: boolean };

let nextId = 0;

@Component({
  selector: 'app-employee-tax-insurance',
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, MoneyPipe, TranslatePipe],
  template: `
    <section class="form-card" [attr.aria-labelledby]="headingId">
      @let current = state();
      <div class="section-head">
        <h2 class="form-title" [id]="headingId">
          {{ 'employees.taxInsurance.title' | translate }}
        </h2>
        @if (current.kind === 'loaded' && canChange(current.value)) {
          <button
            mat-stroked-button
            type="button"
            [disabled]="busy()"
            (click)="change(current.value)"
          >
            <mat-icon>edit</mat-icon>
            {{ 'common.actions.edit' | translate }}
          </button>
        }
      </div>
      @if (current.kind === 'failed') {
        <p class="page-notice error" role="alert">{{ current.errorKey | translate }}</p>
      } @else if (current.kind === 'loading') {
        <mat-progress-bar mode="indeterminate" />
      } @else {
        @let value = current.value;
        <dl>
          <div>
            <dt>{{ 'employees.taxInsurance.dependants' | translate }}</dt>
            <dd>{{ value.dependants }}</dd>
          </div>
          <div>
            <dt>{{ 'employees.taxInsurance.insuranceSalary' | translate }}</dt>
            <dd>
              @if (value.insuranceSalary === null) {
                <span class="muted">{{ 'employees.taxInsurance.none' | translate }}</span>
              } @else {
                {{ value.insuranceSalary | money }}
              }
              @if (value.contractInsuranceSalary; as amount) {
                @if (amount !== value.insuranceSalary) {
                  <p class="cell-note">
                    {{
                      'employees.taxInsurance.contractAmount'
                        | translate: { amount: (amount | money) }
                    }}
                  </p>
                }
              }
            </dd>
          </div>
        </dl>
        @if (value.entries.length > 0) {
          <h3 class="form-group">{{ 'employees.taxInsurance.entries' | translate }}</h3>
          <ul>
            @for (entry of value.entries; track entry.fromMonth) {
              <li>
                {{ 'employees.taxInsurance.entry' | translate: entry }}
                @if (entry.insuranceSalary === null) {
                  {{ 'employees.taxInsurance.fromContract' | translate }}
                } @else {
                  {{ entry.insuranceSalary | money }}
                }
              </li>
            }
          </ul>
        }
      }
    </section>
  `,
  styleUrl: './employee-tax-insurance.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeTaxInsurance {
  readonly source = input.required<TaxInsuranceSource>();

  /** A request for one's own change was sent. */
  readonly requested = output();

  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly headingId = `tax-insurance-${nextId++}`;
  protected readonly busy = signal(false);
  private readonly version = signal(0);

  /** Null is one's own. A text, so a new object for the same person loads nothing again. */
  private readonly employeeId = computed(() => {
    const source = this.source();
    return source.kind === 'employee' ? source.employeeId : null;
  });
  protected readonly state = toSignal(
    toObservable(computed(() => ({ employeeId: this.employeeId(), version: this.version() }))).pipe(
      switchMap(({ employeeId }) => loadValue(this.load(employeeId))),
      keepValueWhileLoading(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<TaxInsurance> },
  );

  protected canChange(value: TaxInsurance): boolean {
    const source = this.source();
    return source.kind === 'own' ? source.canRequest : value.canEdit;
  }

  protected change(current: TaxInsurance): void {
    const employeeId = this.employeeId();
    this.busy.set(true);
    this.api
      .get('/payroll/pay-periods/current')
      .pipe(
        switchMap(({ month }) => {
          this.busy.set(false);
          return this.dialog
            .open<TaxInsuranceDialog, TaxInsuranceDialogData, true>(
              TaxInsuranceDialog,
              createDialogConfig<TaxInsuranceDialogData>(
                {
                  confirm:
                    employeeId === null
                      ? 'employees.taxInsurance.sendRequest'
                      : 'common.actions.save',
                  current,
                  currentMonth: month,
                  save: (change) => this.save(employeeId, change),
                },
                this.injector,
              ),
            )
            .afterClosed();
        }),
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          if (employeeId === null) {
            this.notifier.show('employees.profile.submitted');
            this.requested.emit();
            return;
          }
          this.notifier.show('employees.taxInsurance.saved');
          this.version.update((version) => version + 1);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.notifier.showError(getErrorKey(error));
        },
      });
  }

  private load(employeeId: string | null): Observable<TaxInsurance> {
    return employeeId === null
      ? this.api.get('/me/tax-insurance')
      : this.api.get('/payroll/tax-insurance/{employeeId}', { path: { employeeId } });
  }

  private save(employeeId: string | null, change: SaveTaxInsurance): Observable<unknown> {
    return employeeId === null
      ? this.api.post('/me/profile-change-requests', { taxInsuranceChange: change })
      : this.api.patch('/payroll/tax-insurance/{employeeId}', change, { path: { employeeId } });
  }
}
