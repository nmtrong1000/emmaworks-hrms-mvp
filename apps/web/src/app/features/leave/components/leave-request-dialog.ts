import { DAY_HALVES, ENTITLEMENT_STATUSES } from '@app/core/api/enums';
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
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type LeaveBalance, formatDays } from '@app/shared/models/leave-balance';
import { type Observable, catchError, debounceTime, map, of, startWith, switchMap } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { getCompanyToday, shiftMonth } from '@app/core/i18n/date-format';
import { LanguageService } from '@app/core/i18n/language';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { FilePicker } from '@app/shared/components/file-picker';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';
import {
  ATTACHMENT_ACCEPT,
  type DayHalf,
  type LeavePeriod,
  type LeaveRequestStatus,
  type LeaveType,
  findAttachmentError,
  findReturn,
  getFirstRequestDay,
  getMonth,
} from '@app/features/leave/models/leave';
import { LeaveAttachmentUploader } from '@app/features/leave/services/leave-attachment-uploader';

export interface LeaveRequestDialogData {
  readonly types: readonly LeaveType[];
  /** Annual leave of this year. */
  readonly balance: LeaveBalance;
  readonly startDate: string | null;
}

export interface LeaveRequestSent {
  readonly status: LeaveRequestStatus;
  readonly fileSaved: boolean;
}

interface TypedPeriod extends LeavePeriod {
  readonly leaveTypeId: string;
}

type DayCount =
  | { readonly kind: 'none' }
  | {
      readonly kind: 'counted';
      readonly period: TypedPeriod;
      readonly days: string;
      readonly availableAfter: string | null;
    }
  | { readonly kind: 'failed'; readonly errorKey: string };

const INITIAL_DAYCOUNT: DayCount = { kind: 'none' };

interface Message {
  readonly key: string;
  readonly parameters?: Readonly<Record<string, string | number>>;
}

interface Problem extends Message {
  /** Unpaid leave would solve it. */
  readonly canSwitch: boolean;
}

const LEAVE_GROUPS = { PAID: 'PAID', UNPAID: 'UNPAID' } as const;
type LeaveGroup = keyof typeof LEAVE_GROUPS;

const UNPAID_LEAVE_CODE = 'UNPAID';
const SOCIAL_INSURANCE_CODES: readonly (string | null)[] = ['SICK', 'MATERNITY'];

const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

const LEAVE_LENGTHS = { HALF: 'HALF', DAY: 'DAY', DAYS: 'DAYS' } as const;
type LeaveLength = keyof typeof LEAVE_LENGTHS;

function isAnnual({ balanceRule }: LeaveType): boolean {
  return balanceRule !== null;
}

@Component({
  selector: 'app-leave-request-dialog',
  host: { class: 'dialog-large' },
  imports: [
    Busy,
    FilePicker,
    MatButtonModule,
    MatButtonToggleModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ 'leave.request.title' | translate }}</h2>
      <mat-dialog-content>
        <mat-button-toggle-group
          formControlName="group"
          [attr.aria-label]="'leave.request.group' | translate"
        >
          @for (group of groups; track group) {
            <mat-button-toggle [value]="group" [disabled]="typesOf[group].length === 0">{{
              'leave.request.groups.' + group | translate
            }}</mat-button-toggle>
          }
        </mat-button-toggle-group>

        <mat-form-field appearance="outline">
          <mat-label>{{ 'leave.fields.type' | translate }}</mat-label>
          <mat-select formControlName="leaveTypeId" panelClass="leave-type-panel">
            <mat-select-trigger>{{ selectedType()?.name }}</mat-select-trigger>
            @for (type of typesOf[value().group]; track type.id) {
              <mat-option [value]="type.id">
                <span class="type">
                  {{ type.name }}
                  @if (getLimit(type); as limit) {
                    <span class="muted">{{ limit.key | translate: limit.parameters }}</span>
                  }
                </span>
              </mat-option>
            }
          </mat-select>
          @if (typeHint(); as hint) {
            <mat-hint>{{ hint.key | translate: hint.parameters }}</mat-hint>
          }
          @if (form.controls.leaveTypeId.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.leaveTypeId" />
        </mat-form-field>

        <div class="choice">
          <span class="choice-label" id="leave-length">{{
            'leave.request.length' | translate
          }}</span>
          <mat-button-toggle-group formControlName="length" aria-labelledby="leave-length">
            @for (length of lengthOptions; track length) {
              <mat-button-toggle [value]="length">{{
                'leave.request.lengths.' + length | translate
              }}</mat-button-toggle>
            }
          </mat-button-toggle-group>
        </div>

        @let length = value().length;
        <div class="date">
          <mat-form-field appearance="outline">
            <mat-label>{{
              (length === lengths.DAYS ? 'leave.fields.startDate' : 'leave.fields.date') | translate
            }}</mat-label>
            <input
              matInput
              [matDatepicker]="startPicker"
              [matDatepickerFilter]="dateFilter()"
              [min]="minDate"
              formControlName="startDate"
            />
            <mat-datepicker-toggle matIconSuffix [for]="startPicker" />
            <mat-datepicker #startPicker />
            @if (form.controls.startDate.hasError('matDatepickerParse')) {
              <mat-error>{{ 'validation.date' | translate }}</mat-error>
            } @else if (form.controls.startDate.hasError('matDatepickerFilter')) {
              <mat-error>{{ 'leave.request.notWorkingDay' | translate }}</mat-error>
            } @else if (form.controls.startDate.hasError('matDatepickerMin')) {
              <mat-error>{{ 'leave.calendar.tooLate' | translate: { date: firstDay } }}</mat-error>
            } @else if (form.controls.startDate.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.startDate" />
          </mat-form-field>
          @if (length === lengths.DAYS) {
            <mat-button-toggle-group
              formControlName="startHalf"
              [attr.aria-label]="'leave.fields.startHalf' | translate"
            >
              @for (half of halves; track half) {
                <mat-button-toggle [value]="half">{{
                  'enums.DayHalf.' + half | translate
                }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          } @else if (length === lengths.HALF) {
            <mat-button-toggle-group
              formControlName="half"
              [attr.aria-label]="'leave.request.half' | translate"
            >
              @for (half of halves; track half) {
                <mat-button-toggle [value]="half">{{
                  'enums.DayHalf.' + half | translate
                }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          }
        </div>
        @if (length === lengths.DAYS) {
          <div class="date">
            <mat-form-field appearance="outline">
              <mat-label>{{ 'leave.fields.endDate' | translate }}</mat-label>
              <input
                matInput
                [matDatepicker]="endPicker"
                [matDatepickerFilter]="dateFilter()"
                [min]="endMin()"
                formControlName="endDate"
              />
              <mat-datepicker-toggle matIconSuffix [for]="endPicker" />
              <mat-datepicker #endPicker [startAt]="endMin()" />
              @if (form.controls.endDate.hasError('matDatepickerParse')) {
                <mat-error>{{ 'validation.date' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('matDatepickerFilter')) {
                <mat-error>{{ 'leave.request.notWorkingDay' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('matDatepickerMin')) {
                <mat-error>{{ 'leave.request.endBeforeStart' | translate }}</mat-error>
              } @else if (form.controls.endDate.hasError('required')) {
                <mat-error>{{ 'validation.required' | translate }}</mat-error>
              }
              <mat-error [appServerError]="form.controls.endDate" />
            </mat-form-field>
            <mat-button-toggle-group
              formControlName="endHalf"
              [attr.aria-label]="'leave.fields.endHalf' | translate"
            >
              @for (half of halves; track half) {
                <mat-button-toggle [value]="half">{{
                  'enums.DayHalf.' + half | translate
                }}</mat-button-toggle>
              }
            </mat-button-toggle-group>
          </div>
        }

        @if (summary(); as shown) {
          <div class="summary" aria-live="polite">
            @if (problem(); as reason) {
              <p class="error" role="alert">{{ reason.key | translate: reason.parameters }}</p>
              @if (reason.canSwitch) {
                <button mat-button type="button" (click)="switchToUnpaid()">
                  {{ 'leave.request.switchToUnpaid' | translate }}
                </button>
              }
            } @else {
              <p>{{ shown.text }}</p>
              <p class="muted">
                {{ shown.back }}
                @if (shown.availableAfter !== null) {
                  {{ 'leave.request.availableAfter' | translate: { days: shown.availableAfter } }}
                }
              </p>
            }
          </div>
        } @else if (countErrorKey(); as key) {
          <div class="summary">
            <p class="error" role="alert">{{ key | translate }}</p>
          </div>
        }

        @if (selectedType()?.attachmentsAllowed) {
          <app-file-picker
            [label]="'leave.attachments.optionalFile' | translate"
            [hint]="'leave.attachments.fileHint' | translate"
            [accept]="accept"
            [fileName]="file()?.name ?? null"
            [errorKey]="fileErrorKey()"
            [disabled]="busy()"
            (fileChosen)="chooseFile($event)"
          />
        }

        <mat-form-field appearance="outline">
          <mat-label>{{
            (reasonRequired() ? 'leave.fields.reason' : 'leave.fields.optionalReason') | translate
          }}</mat-label>
          <textarea matInput formControlName="reason" rows="3" maxlength="500"></textarea>
          @if (form.controls.reason.hasError('required')) {
            <mat-error>{{ 'validation.required' | translate }}</mat-error>
          }
          <mat-error [appServerError]="form.controls.reason" />
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button
          mat-flat-button
          type="submit"
          [appBusy]="busy()"
          [disabled]="busy() || problem() !== null"
        >
          {{ 'leave.request.send' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './leave-request-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveRequestDialog {
  protected readonly data = inject<LeaveRequestDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<LeaveRequestDialog, LeaveRequestSent>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly language = inject(LanguageService);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  private readonly attachments = inject(LeaveAttachmentUploader);
  protected readonly busy = signal(false);
  protected readonly firstDay = getFirstRequestDay(getCompanyToday());
  protected readonly minDate = fromDay(this.firstDay);

  private readonly closedDays = signal<ReadonlyMap<string, ReadonlySet<string>>>(new Map());
  private readonly loadingMonths = new Set<string>();

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly lengths = LEAVE_LENGTHS;
  protected readonly lengthOptions = Object.values(LEAVE_LENGTHS);
  protected readonly halves = Object.values(DAY_HALVES);
  protected readonly groups = Object.values(LEAVE_GROUPS);
  /** The usual type of each group is its first: annual leave, and leave that is only unpaid. */
  protected readonly typesOf: Readonly<Record<LeaveGroup, readonly LeaveType[]>> = {
    PAID: this.sortUsualFirst(true, isAnnual),
    UNPAID: this.sortUsualFirst(false, ({ code }) => code === UNPAID_LEAVE_CODE),
  };
  private readonly hasAnnualLeft =
    this.data.balance.status === ENTITLEMENT_STATUSES.CALCULATED &&
    Number(this.data.balance.availableDays) > 0;
  private readonly initialGroup = this.pickInitialGroup();
  protected readonly accept = ATTACHMENT_ACCEPT;
  protected readonly file = signal<File | null>(null);
  protected readonly fileErrorKey = signal<string | null>(null);
  protected readonly form = this.formBuilder.group({
    group: this.formBuilder.control<LeaveGroup>(this.initialGroup),
    leaveTypeId: [this.typesOf[this.initialGroup][0]?.id ?? '', required],
    length: this.formBuilder.control<LeaveLength>(LEAVE_LENGTHS.DAY),
    startDate: this.formBuilder.control<Date | null>(
      this.data.startDate === null ? null : fromDay(this.data.startDate),
      required,
    ),
    half: this.formBuilder.control<DayHalf>(DAY_HALVES.MORNING),
    endDate: this.formBuilder.control<Date | null>({ value: null, disabled: true }, required),
    startHalf: this.formBuilder.control<DayHalf>(DAY_HALVES.MORNING),
    endHalf: this.formBuilder.control<DayHalf>(DAY_HALVES.AFTERNOON),
    reason: ['', Validators.maxLength(500)],
  });

  protected readonly value = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      map(() => this.form.getRawValue()),
    ),
    { requireSync: true },
  );

  protected readonly selectedType = computed(
    () => this.data.types.find((type) => type.id === this.value().leaveTypeId) ?? null,
  );
  protected readonly endMin = computed(() => {
    const start = this.value().startDate ?? this.minDate;
    return new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
  });

  protected readonly reasonRequired = computed(() => this.selectedType()?.reasonRequired ?? true);

  protected readonly typeHint = computed((): Message | null => {
    const type = this.selectedType();
    if (type === null) return null;
    const { status, year } = this.data.balance;
    if (type.code === UNPAID_LEAVE_CODE && !this.hasAnnualLeft) {
      return status === ENTITLEMENT_STATUSES.CALCULATED
        ? { key: 'leave.request.hints.noneLeft', parameters: { year } }
        : { key: 'leave.request.hints.notCalculated' };
    }
    return !type.paid && SOCIAL_INSURANCE_CODES.includes(type.code)
      ? { key: 'leave.request.hints.socialInsurance' }
      : this.getLimit(type);
  });

  protected readonly dateFilter = computed(() => {
    const closed = this.closedDays();
    return (date: Date | null): boolean => {
      if (date === null) return true;
      const day = toDay(date);
      const month = getMonth(day);
      const days = closed.get(month);
      if (days === undefined) {
        this.loadMonth(month);
        return true;
      }
      return !days.has(day);
    };
  });

  protected readonly dayCount = toSignal(
    this.form.valueChanges.pipe(
      startWith(null),
      debounceTime(300),
      map(() => this.readPeriod()),
      switchMap((period) =>
        period === null ? of<DayCount>({ kind: 'none' }) : this.count(period),
      ),
    ),
    { initialValue: INITIAL_DAYCOUNT },
  );

  protected readonly summary = computed(() => {
    const count = this.dayCount();
    if (count.kind !== 'counted') return null;
    const { period, days, availableAfter } = count;
    const back = findReturn(period, this.closedDays());
    return {
      text: this.text('leave.request.summary', {
        days: this.formatDays(days),
        period: this.describe(period),
      }),
      back:
        back === null
          ? ''
          : this.text(`leave.request.back.${back.half}`, { date: this.describeDay(back.date) }),
      availableAfter: availableAfter === null ? null : this.formatDays(availableAfter),
    };
  });

  protected readonly problem = computed((): Problem | null => {
    const count = this.dayCount();
    const type = this.selectedType();
    // The count of the type chosen before says nothing about this one.
    if (count.kind !== 'counted' || type === null || count.period.leaveTypeId !== type.id) {
      return null;
    }
    const days = this.formatDays(count.days);
    if (type.maxDaysPerRequest !== null && Number(count.days) > Number(type.maxDaysPerRequest)) {
      const max = this.formatDays(type.maxDaysPerRequest);
      return {
        key: 'leave.request.problems.maxDays',
        parameters: { type: type.name, max, days },
        canSwitch: false,
      };
    }
    if (!isAnnual(type)) return null;
    const year = Number(count.period.startDate.slice(0, 4));
    if (count.availableAfter === null) {
      return year === this.data.balance.year &&
        this.data.balance.status === ENTITLEMENT_STATUSES.NOT_CALCULATED
        ? { key: 'leave.request.problems.notCalculated', canSwitch: true }
        : null;
    }
    if (Number(count.availableAfter) >= 0) return null;
    const left = Number(count.availableAfter) + Number(count.days);
    return left > 0
      ? {
          key: 'leave.request.problems.overBalance',
          parameters: { left: this.formatDays(String(left)), days },
          canSwitch: true,
        }
      : {
          key: 'leave.request.problems.noneLeft',
          parameters: { year, days },
          canSwitch: true,
        };
  });

  protected readonly countErrorKey = computed(() => {
    const count = this.dayCount();
    return count.kind === 'failed' ? count.errorKey : null;
  });

  constructor() {
    const today = getCompanyToday();
    this.loadMonth(getMonth(today));
    this.requireReason(this.form.controls.leaveTypeId.value);
    this.form.controls.group.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((group) => {
        this.form.controls.leaveTypeId.setValue(this.typesOf[group][0]?.id ?? '');
      });
    this.form.controls.leaveTypeId.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((typeId) => {
        this.requireReason(typeId);
      });
    this.form.controls.length.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((length) => {
        const endDate = this.form.controls.endDate;
        if (length === LEAVE_LENGTHS.DAYS) {
          endDate.enable();
        } else {
          endDate.disable();
        }
      });
  }

  protected getLimit(type: LeaveType): Message | null {
    if (isAnnual(type)) {
      return this.data.balance.status === ENTITLEMENT_STATUSES.CALCULATED
        ? {
            key: 'leave.types.left',
            parameters: { days: this.formatDays(this.data.balance.availableDays) },
          }
        : { key: 'leave.types.notCalculated' };
    }
    return type.maxDaysPerRequest === null
      ? null
      : {
          key: 'leave.types.maxDays',
          parameters: { days: this.formatDays(type.maxDaysPerRequest) },
        };
  }

  protected switchToUnpaid(): void {
    this.form.controls.group.setValue(LEAVE_GROUPS.UNPAID);
  }

  protected chooseFile(file: File): void {
    this.file.set(file);
    this.fileErrorKey.set(findAttachmentError(file));
  }

  protected save(): void {
    const period = this.readPeriod();
    const reason = this.form.controls.reason.value.trim();
    const file = this.selectedType()?.attachmentsAllowed === true ? this.file() : null;
    if (
      this.form.invalid ||
      period === null ||
      (this.reasonRequired() && reason === '') ||
      (file !== null && this.fileErrorKey() !== null)
    ) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.api
      .post('/me/leave-requests', { ...period, ...(reason === '' ? {} : { reason }) })
      .pipe(
        switchMap(({ id, status }) =>
          this.attach(id, file).pipe(map((fileSaved) => ({ status, fileSaved }))),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (sent) => {
          this.dialogRef.close(sent);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'leave.fields.' });
        },
      });
  }

  /** The request is sent by now, so a file that fails must not keep the form open to send it again. */
  private attach(requestId: string, file: File | null): Observable<boolean> {
    return file === null
      ? of(true)
      : this.attachments.upload(requestId, file).pipe(
          map(() => true),
          catchError(() => of(false)),
        );
  }

  private sortUsualFirst(
    paid: boolean,
    isUsual: (type: LeaveType) => boolean,
  ): readonly LeaveType[] {
    const types = this.data.types.filter((type) => type.paid === paid);
    return [...types.filter(isUsual), ...types.filter((type) => !isUsual(type))];
  }

  private pickInitialGroup(): LeaveGroup {
    const [first, second]: readonly LeaveGroup[] = this.hasAnnualLeft
      ? [LEAVE_GROUPS.PAID, LEAVE_GROUPS.UNPAID]
      : [LEAVE_GROUPS.UNPAID, LEAVE_GROUPS.PAID];
    return this.typesOf[first].length > 0 ? first : second;
  }

  private requireReason(typeId: string): void {
    const { reason } = this.form.controls;
    if (this.data.types.find(({ id }) => id === typeId)?.reasonRequired === true) {
      reason.addValidators(required);
    } else {
      reason.removeValidators(required);
    }
    reason.updateValueAndValidity();
  }

  private formatDays(value: string): string {
    return formatDays(value, this.language.current());
  }

  private text(key: string, parameters: Readonly<Record<string, string>>): string {
    return String(this.translate.instant(key, parameters));
  }

  private describeDay(day: string): string {
    const weekday = this.text(`leave.calendar.weekdays.${WEEKDAYS[fromDay(day).getDay()]}`, {});
    return `${weekday}\u00a0${day}`;
  }

  private describe({ startDate, startHalf, endDate, endHalf }: LeavePeriod): string {
    const start = this.describeDay(startDate);
    if (startDate !== endDate) {
      return [
        this.text(`leave.request.spans.start.${startHalf}`, { date: start }),
        this.text(`leave.request.spans.end.${endHalf}`, { date: this.describeDay(endDate) }),
      ].join(' ');
    }
    return startHalf === endHalf
      ? this.text(`leave.request.spans.half.${startHalf}`, { date: start })
      : this.text('leave.request.spans.day', { date: start });
  }

  private readPeriod(): TypedPeriod | null {
    const value = this.form.getRawValue();
    if (value.leaveTypeId === '' || value.startDate === null) {
      return null;
    }
    const startDate = toDay(value.startDate);
    switch (value.length) {
      case LEAVE_LENGTHS.HALF:
        return {
          leaveTypeId: value.leaveTypeId,
          startDate,
          startHalf: value.half,
          endDate: startDate,
          endHalf: value.half,
        };
      case LEAVE_LENGTHS.DAY:
        return {
          leaveTypeId: value.leaveTypeId,
          startDate,
          startHalf: DAY_HALVES.MORNING,
          endDate: startDate,
          endHalf: DAY_HALVES.AFTERNOON,
        };
      case LEAVE_LENGTHS.DAYS:
        return value.endDate === null || toDay(value.endDate) <= startDate
          ? null
          : {
              leaveTypeId: value.leaveTypeId,
              startDate,
              startHalf: value.startHalf,
              endDate: toDay(value.endDate),
              endHalf: value.endHalf,
            };
    }
  }

  private count(period: TypedPeriod): Observable<DayCount> {
    // The day back at work can be in the month after.
    const end = getMonth(period.endDate);
    this.loadMonth(end);
    this.loadMonth(shiftMonth(end, 1));
    return this.api.post('/me/leave-day-count', period).pipe(
      map((count): DayCount => ({
        kind: 'counted',
        period,
        days: count.days,
        availableAfter: count.availableAfterDays,
      })),
      catchError((error: unknown) =>
        of<DayCount>({ kind: 'failed', errorKey: getErrorKey(error) }),
      ),
    );
  }

  private loadMonth(month: string): void {
    if (this.loadingMonths.has(month)) return;
    this.loadingMonths.add(month);
    this.api
      .get('/administration/calendar-months/{month}', { path: { month } })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (calendar) => {
          const closed = new Set(
            calendar.days.filter((day) => !day.working).map((day) => day.date),
          );
          this.closedDays.update((current) => new Map(current).set(month, closed));
        },
        error: () => {
          // The API still refuses a non-working day; let the month be tried again.
          this.loadingMonths.delete(month);
        },
      });
  }
}
