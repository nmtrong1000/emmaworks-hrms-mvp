import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Busy } from '@app/shared/directives/busy';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { required } from '@app/shared/validators';
import {
  ENTRY_TYPES,
  type SaveWorkingCalendarEntry,
  type WorkingCalendarEntryType,
} from '@app/features/administration/models/working-calendar';

export interface CalendarEntryDialogData {
  /** Translation key of the title. */
  readonly title: string;
  readonly entry: SaveWorkingCalendarEntry | null;
  readonly save: (entry: SaveWorkingCalendarEntry) => Observable<unknown>;
}

/** A make-up working day is one Saturday or Sunday. */
function isWeekend(date: Date | null): boolean {
  return date === null || date.getDay() === 0 || date.getDay() === 6;
}

/**
 * Adds or changes a public holiday (a range of days off) or a make-up working day (one weekend
 * day) (AC-5.01); closes with `true` once saved.
 */
@Component({
  selector: 'app-calendar-entry-dialog',
  host: { class: 'dialog-medium' },
  imports: [
    Busy,
    ServerError,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.title | translate }}</h2>
      <mat-dialog-content>
        <mat-form-field class="field" appearance="outline">
          <mat-label>{{ 'administration.calendar.name' | translate }}</mat-label>
          <input matInput formControlName="name" maxlength="100" cdkFocusInitial />
          @if (form.controls.name.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.name" />
        </mat-form-field>
        <mat-radio-group
          class="types"
          formControlName="type"
          [attr.aria-label]="'administration.calendar.type' | translate"
        >
          @for (type of types; track type) {
            <mat-radio-button [value]="type">
              {{ 'administration.calendar.types.' + type | translate }}
            </mat-radio-button>
          }
        </mat-radio-group>
        <div class="dates">
          <mat-form-field appearance="outline">
            <mat-label>
              {{
                (isWorkingDay()
                  ? 'administration.calendar.date'
                  : 'administration.calendar.startDate'
                ) | translate
              }}
            </mat-label>
            <input matInput [matDatepicker]="startPicker" formControlName="startDate" />
            <mat-datepicker-toggle matIconSuffix [for]="startPicker" />
            <mat-datepicker #startPicker />
            <mat-hint>yyyy-MM-dd</mat-hint>
            @if (form.controls.startDate.hasError('matDatepickerParse')) {
              <mat-error>{{ 'validation.date' | translate }}</mat-error>
            } @else if (form.controls.startDate.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.startDate" />
          </mat-form-field>
          @if (!isWorkingDay()) {
            <mat-form-field appearance="outline">
              <mat-label>{{ 'administration.calendar.endDate' | translate }}</mat-label>
              <input
                matInput
                [matDatepicker]="endPicker"
                [min]="form.controls.startDate.value"
                formControlName="endDate"
              />
              <mat-datepicker-toggle matIconSuffix [for]="endPicker" />
              <mat-datepicker #endPicker />
              <mat-hint>yyyy-MM-dd</mat-hint>
              @if (form.controls.endDate.hasError('matDatepickerParse')) {
                <mat-error>{{ 'validation.date' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('matDatepickerMin')) {
                <mat-error>{{ 'administration.calendar.endBeforeStart' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('required')) {
                <mat-error>{{ 'validation.required' | translate }}</mat-error>
              }
              <mat-error [appServerError]="form.controls.endDate" />
            </mat-form-field>
          }
        </div>
        @if (isWorkingDay() && !isWeekendDay()) {
          <p class="form-error" role="alert">
            {{ 'administration.calendar.weekendOnly' | translate }}
          </p>
        }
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
  styleUrl: './calendar-entry-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarEntryDialog {
  protected readonly data = inject<CalendarEntryDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<CalendarEntryDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly types = ENTRY_TYPES;

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    name: [this.data.entry?.name ?? '', [required, Validators.maxLength(100)]],
    type: this.formBuilder.control<WorkingCalendarEntryType>(this.data.entry?.type ?? 'DAY_OFF'),
    startDate: this.formBuilder.control<Date | null>(
      this.data.entry === null ? null : fromDay(this.data.entry.startDate),
      required,
    ),
    endDate: this.formBuilder.control<Date | null>(
      this.data.entry === null ? null : fromDay(this.data.entry.endDate),
      required,
    ),
  });

  private readonly value = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });
  protected readonly isWorkingDay = computed(() => this.value().type === 'WORKING_DAY');
  protected readonly isWeekendDay = computed(() => isWeekend(this.value().startDate ?? null));

  protected save(): void {
    const value = this.form.getRawValue();
    const name = value.name.trim();
    const end = this.isWorkingDay() ? value.startDate : value.endDate;
    if (
      this.form.controls.name.invalid ||
      this.form.controls.startDate.invalid ||
      (!this.isWorkingDay() && this.form.controls.endDate.invalid) ||
      name === '' ||
      value.startDate === null ||
      end === null ||
      (this.isWorkingDay() && !this.isWeekendDay())
    ) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.data
      .save({ name, type: value.type, startDate: toDay(value.startDate), endDate: toDay(end) })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'administration.calendar.' });
        },
      });
  }
}
