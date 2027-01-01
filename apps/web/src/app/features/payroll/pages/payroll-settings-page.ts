import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, filter, forkJoin, map, switchMap } from 'rxjs';
import { ApiClient, type QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { countDays, getCompanyToday } from '@app/core/i18n/date-format';
import { LanguageService } from '@app/core/i18n/language';
import { formatMoney } from '@app/core/i18n/money';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { ConfirmDialog, type ConfirmDialogData } from '@app/shared/components/confirm-dialog';
import { DataTable } from '@app/shared/components/data-table';
import { POLICY_TABS, PageTabs } from '@app/shared/components/page-tabs';
import { StatusChip } from '@app/shared/components/status-chip';
import { TableCell } from '@app/shared/components/table-cell';
import type { PayPeriod } from '@app/shared/models/pay-period';
import { createTable } from '@app/shared/table-state';
import {
  CutOffDayDialog,
  type CutOffDayDialogData,
} from '@app/features/payroll/components/cut-off-day-dialog';
import {
  RateSetDialog,
  type RateSetDialogData,
} from '@app/features/payroll/components/rate-set-dialog';
import {
  CUT_OFF_STATE_TONE,
  findCutOffDay,
  getPeriodAfter,
  getPeriodBefore,
  listCutOffStates,
} from '@app/features/payroll/models/cut-off-day';
import { type RateSet, formatRate, sumRates } from '@app/features/payroll/models/rate-set';

interface ShownPeriod extends PayPeriod {
  readonly kind: 'PREVIOUS' | 'CURRENT' | 'NEXT';
  readonly days: number;
  /** Until its last day; 0 on that day. */
  readonly daysLeft: number;
}

interface CutOffSettings {
  /** The month of the current period. */
  readonly currentMonth: string;
  /** The previous, the current and the next one. */
  readonly periods: readonly ShownPeriod[];
  /** Of the current period; null is the end of the month. */
  readonly cutOffDay: number | null;
  readonly cutOffs: ReturnType<typeof listCutOffStates>;
}

const CUT_OFF_PAGE_SIZE = 100;

function toShownPeriod(period: PayPeriod, kind: ShownPeriod['kind']): ShownPeriod {
  return {
    ...period,
    kind,
    days: countDays(period.from, period.to),
    daysLeft: countDays(getCompanyToday(), period.to) - 1,
  };
}

@Component({
  selector: 'app-payroll-settings-page',
  imports: [
    DataTable,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    PageTabs,
    StatusChip,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './payroll-settings-page.html',
  styleUrl: './payroll-settings-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PayrollSettingsPage {
  private readonly api = inject(ApiClient);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly language = inject(LanguageService);
  private readonly notifier = inject(Notifier);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly policyTabs = POLICY_TABS;
  protected readonly stateTone = CUT_OFF_STATE_TONE;
  protected readonly busy = signal(false);
  private readonly version = signal(0);

  protected readonly settings = toSignal(
    toObservable(this.version).pipe(
      switchMap(() => loadValue(this.loadCutOffSettings())),
      keepValueWhileLoading(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<CutOffSettings> },
  );

  protected readonly table = createTable({
    name: 'payroll-rate-sets',
    columns: [
      {
        key: 'effectiveFrom',
        label: 'payroll.rateSets.fields.effectiveFrom',
        sort: 'effectiveFrom',
      },
      { key: 'firstPeriod', label: 'payroll.rateSets.firstPeriod' },
      {
        key: 'insuranceRates',
        label: 'payroll.rateSets.insuranceRates',
        numeric: true,
        text: (set: RateSet) =>
          [
            this.showRate([
              set.employeeSocialRate,
              set.employeeHealthRate,
              set.employeeUnemploymentRate,
            ]),
            this.showRate([
              set.employerSocialRate,
              set.employerHealthRate,
              set.employerUnemploymentRate,
            ]),
          ].join(' / '),
      },
      {
        key: 'socialHealthCap',
        label: 'payroll.rateSets.socialHealthCapHeader',
        numeric: true,
        text: (set: RateSet) => this.showMoney(set.socialHealthCap),
      },
      {
        key: 'personalDeduction',
        label: 'payroll.rateSets.personalDeductionHeader',
        numeric: true,
        text: (set: RateSet) => this.showMoney(set.personalDeduction),
      },
      {
        key: 'dependantDeduction',
        label: 'payroll.rateSets.dependantDeductionHeader',
        numeric: true,
        text: (set: RateSet) => this.showMoney(set.dependantDeduction),
      },
      { key: 'actions', label: 'common.actions.label' },
    ],
    load: (query: QueryParams<'/payroll/rate-sets'>) =>
      this.api.getPage('/payroll/rate-sets', { query }),
  });

  protected changeCutOffDay({ currentMonth, cutOffs }: CutOffSettings): void {
    this.dialog
      .open<CutOffDayDialog, CutOffDayDialogData, true>(
        CutOffDayDialog,
        createDialogConfig<CutOffDayDialogData>(
          {
            currentMonth,
            cutOffs,
            preview: (change) => this.api.post('/payroll/cut-off-days/preview', change),
            save: (change) => this.api.post('/payroll/cut-off-days', change),
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('payroll.saved');
        this.version.update((version) => version + 1);
        // The first period of each set depends on the cut-off day.
        this.table.reload();
      });
  }

  /** The form starts with the latest set, which a new one mostly repeats. */
  protected add(): void {
    this.busy.set(true);
    this.api
      .getPage('/payroll/rate-sets', { query: { page: 1, pageSize: 1, sort: '-effectiveFrom' } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ items }) => {
          this.busy.set(false);
          this.askRateSet({
            title: 'payroll.rateSets.add',
            values: items.at(0) ?? null,
            effectiveFrom: null,
            save: (set) => this.api.post('/payroll/rate-sets', set),
          });
        },
        error: (error: unknown) => {
          this.showFailure(error);
        },
      });
  }

  protected edit(set: RateSet): void {
    this.askRateSet({
      title: 'payroll.rateSets.edit',
      values: set,
      effectiveFrom: set.effectiveFrom,
      save: (changed) =>
        this.api.patch('/payroll/rate-sets/{id}', changed, { path: { id: set.id } }),
    });
  }

  protected remove(set: RateSet): void {
    this.dialog
      .open<ConfirmDialog, ConfirmDialogData, boolean>(
        ConfirmDialog,
        createDialogConfig(
          {
            title: 'payroll.rateSets.delete',
            message: 'payroll.rateSets.deleteConfirm',
            confirm: 'common.actions.delete',
            parameters: { date: set.effectiveFrom },
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((confirmed) => confirmed === true),
        switchMap(() => {
          this.busy.set(true);
          return this.api.delete('/payroll/rate-sets/{id}', { path: { id: set.id } });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('payroll.rateSets.deleted');
          this.table.reload();
        },
        error: (error: unknown) => {
          this.showFailure(error);
        },
      });
  }

  private askRateSet(data: RateSetDialogData): void {
    this.dialog
      .open<RateSetDialog, RateSetDialogData, true>(
        RateSetDialog,
        createDialogConfig(data, this.injector),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('payroll.saved');
        this.table.reload();
      });
  }

  private showFailure(error: unknown): void {
    this.busy.set(false);
    this.notifier.showError(getErrorKey(error));
  }

  private showRate(rates: readonly string[]): string {
    return formatRate(sumRates(rates), this.language.current());
  }

  private showMoney(amount: string): string {
    return formatMoney(amount, this.language.current());
  }

  private loadCutOffSettings(): Observable<CutOffSettings> {
    return forkJoin([
      this.api.get('/payroll/pay-periods/current'),
      this.api.getPage('/payroll/cut-off-days', {
        query: { page: 1, pageSize: CUT_OFF_PAGE_SIZE },
      }),
    ]).pipe(
      map(([current, { items }]) => ({
        currentMonth: current.month,
        periods: [
          toShownPeriod(getPeriodBefore(current, items), 'PREVIOUS'),
          toShownPeriod(current, 'CURRENT'),
          toShownPeriod(getPeriodAfter(current, items), 'NEXT'),
        ],
        cutOffDay: findCutOffDay(items, current.month),
        cutOffs: listCutOffStates(items, current.month),
      })),
    );
  }
}
