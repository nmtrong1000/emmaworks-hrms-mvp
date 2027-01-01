import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, map, startWith, switchMap } from 'rxjs';
import { type LoadState, keepValueWhileLoading, loadValue } from '@app/core/api/load-state';
import { countDays } from '@app/core/i18n/date-format';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { listStartPeriods } from '@app/shared/models/pay-period';
import {
  CUT_OFF_DAYS,
  type CutOffDay,
  type CutOffPreview,
  type SaveCutOffDay,
  findCutOffDay,
  listReplacedMonths,
} from '@app/features/payroll/models/cut-off-day';

export interface CutOffDayDialogData {
  /** The month of the current pay period. */
  readonly currentMonth: string;
  readonly cutOffs: readonly CutOffDay[];
  readonly preview: (change: SaveCutOffDay) => Observable<CutOffPreview>;
  readonly save: (change: SaveCutOffDay) => Observable<unknown>;
}

@Component({
  selector: 'app-cut-off-day-dialog',
  host: { class: 'dialog-medium' },
  imports: [
    Busy,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatSelectModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'payroll.cutOff.change' | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'payroll.cutOff.title' | translate }}</mat-label>
          <mat-select formControlName="cutOffDay">
            <mat-option [value]="0">{{ 'payroll.cutOff.endOfMonth' | translate }}</mat-option>
            @for (day of days; track day) {
              <mat-option [value]="day">{{ 'payroll.cutOff.day' | translate: { day } }}</mat-option>
            }
          </mat-select>
          <mat-error [appServerError]="form.controls.cutOffDay" />
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>{{ 'payroll.fromMonth' | translate }}</mat-label>
          <mat-select formControlName="fromMonth">
            @for (month of months; track month) {
              <mat-option [value]="month">{{ month }}</mat-option>
            }
          </mat-select>
          <mat-error [appServerError]="form.controls.fromMonth" />
        </mat-form-field>

        <div class="preview" aria-live="polite">
          @let shown = preview();
          @if (shown.kind === 'failed') {
            <p class="page-notice error">{{ shown.errorKey | translate }}</p>
          } @else if (shown.kind === 'loaded') {
            @let first = shown.value.firstPeriod;
            @let next = shown.value.nextPeriod;
            <p>
              {{
                'payroll.cutOff.result'
                  | translate
                    : {
                        month: first.month,
                        from: first.from,
                        to: first.to,
                        count: countDays(first.from, first.to),
                        nextFrom: next.from,
                        nextMonth: next.month,
                      }
              }}
            </p>
          }
          @if (replacedMonths(); as replaced) {
            <p class="page-notice">
              {{ 'payroll.cutOff.replaces' | translate: { months: replaced } }}
            </p>
          }
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'common.actions.save' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './cut-off-day-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CutOffDayDialog {
  private readonly data = inject<CutOffDayDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<CutOffDayDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);

  protected readonly countDays = countDays;
  protected readonly days = CUT_OFF_DAYS;
  protected readonly months = listStartPeriods(this.data.currentMonth, this.data.currentMonth);
  protected readonly form = inject(NonNullableFormBuilder).group({
    /** 0 is the end of the month: a select shows null as nothing chosen. */
    cutOffDay: [findCutOffDay(this.data.cutOffs, this.data.currentMonth) ?? 0],
    fromMonth: [this.data.currentMonth],
  });

  private readonly change$ = this.form.valueChanges.pipe(
    startWith(null),
    map(() => this.readChange()),
  );
  protected readonly preview = toSignal(
    this.change$.pipe(
      switchMap((change) => loadValue(this.data.preview(change))),
      keepValueWhileLoading(),
    ),
    { initialValue: { kind: 'loading' } satisfies LoadState<CutOffPreview> },
  );
  protected readonly replacedMonths = toSignal(
    this.change$.pipe(
      map(({ fromMonth }) => listReplacedMonths(this.data.cutOffs, fromMonth).join(', ')),
    ),
    { initialValue: '' },
  );

  protected save(): void {
    this.busy.set(true);
    this.data
      .save(this.readChange())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form });
        },
      });
  }

  private readChange(): SaveCutOffDay {
    const { cutOffDay, fromMonth } = this.form.getRawValue();
    return { cutOffDay: cutOffDay === 0 ? null : cutOffDay, fromMonth };
  }
}
