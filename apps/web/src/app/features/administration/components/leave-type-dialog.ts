import { GENDERS } from '@app/core/api/enums';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { ColorDot } from '@app/shared/components/color-dot';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { HALF_DAYS_PATTERN, required } from '@app/shared/validators';
import {
  type BalanceRule,
  type Gender,
  DEFAULT_LEAVE_TYPE_COLOR,
  LEAVE_TYPE_COLORS,
  type LeaveType,
  type SaveLeaveType,
} from '@app/features/administration/models/leave-settings';

function toApiDays(value: string): string {
  return value.trim().replace(',', '.');
}

function toFormGender(gender: Gender | null): Gender | '' {
  return gender ?? '';
}

export interface LeaveTypeDialogData {
  readonly title: string;
  readonly type: LeaveType | null;
  readonly save: (type: SaveLeaveType) => Observable<unknown>;
}

@Component({
  selector: 'app-leave-type-dialog',
  host: {
    '[class.dialog-large]': 'data.type?.balanceRule',
    '[class.dialog-medium]': '!data.type?.balanceRule',
  },
  imports: [
    Busy,
    ColorDot,
    MatButtonModule,
    MatCheckboxModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="save()">
      <h2 mat-dialog-title>{{ data.title | translate }}</h2>
      <mat-dialog-content>
        <div class="identity">
          <mat-form-field appearance="outline" class="color">
            <mat-label>{{ 'administration.leave.fields.color' | translate }}</mat-label>
            <mat-select
              formControlName="color"
              panelClass="color-panel"
              [panelWidth]="240"
              [hideSingleSelectionIndicator]="true"
            >
              <mat-select-trigger>
                <span
                  role="img"
                  [attr.aria-label]="
                    'administration.leave.colors.' + findColorName(form.controls.color.value)
                      | translate
                  "
                >
                  <app-color-dot class="swatch" [color]="form.controls.color.value" />
                </span>
              </mat-select-trigger>
              @for (color of colors; track color.code) {
                @let name = 'administration.leave.colors.' + color.name | translate;
                <mat-option [value]="color.code" [attr.aria-label]="name">
                  <app-color-dot class="swatch" [color]="color.code" />
                </mat-option>
              }
            </mat-select>
            <mat-error [appServerError]="form.controls.color" />
          </mat-form-field>
          <mat-form-field appearance="outline" class="name">
            <mat-label>{{ 'administration.leave.fields.name' | translate }}</mat-label>
            <input matInput formControlName="name" cdkFocusInitial maxlength="100" />
            @if (form.controls.name.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.name" />
          </mat-form-field>
        </div>
        @if (rule === null) {
          <mat-form-field appearance="outline">
            <mat-label>{{ 'administration.leave.fields.maxDaysPerRequest' | translate }}</mat-label>
            <input matInput inputmode="decimal" formControlName="maxDaysPerRequest" />
            <mat-hint>{{ 'administration.leave.maxDaysHint' | translate }}</mat-hint>
            @if (form.controls.maxDaysPerRequest.hasError('pattern')) {
              <mat-error>{{ 'administration.leave.halfDays' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.maxDaysPerRequest" />
          </mat-form-field>
        }
        <div class="checks">
          <mat-checkbox formControlName="paid">
            {{ 'administration.leave.fields.paid' | translate }}
          </mat-checkbox>
          <mat-checkbox formControlName="attachmentsAllowed">
            {{ 'administration.leave.fields.attachmentsAllowed' | translate }}
          </mat-checkbox>
        </div>
        @if (rule !== null) {
          <section class="balance" formGroupName="balanceRule" aria-labelledby="balance-title">
            <h3 id="balance-title">{{ 'administration.leave.balanceTitle' | translate }}</h3>
            <p class="muted hint">{{ 'administration.leave.balanceIntro' | translate }}</p>
            <div class="pair">
              @for (field of dayFields; track field) {
                <mat-form-field appearance="outline">
                  <mat-label>{{ 'administration.leave.fields.' + field | translate }}</mat-label>
                  <input matInput inputmode="decimal" [formControlName]="field" />
                  @if (form.controls.balanceRule.controls[field].hasError('required')) {
                    <mat-error>{{ 'validation.required' | translate }}</mat-error>
                  } @else if (form.controls.balanceRule.controls[field].hasError('pattern')) {
                    <mat-error>{{ 'administration.leave.halfDays' | translate }}</mat-error>
                  }
                  <mat-error [appServerError]="form.controls.balanceRule.controls[field]" />
                </mat-form-field>
              }
            </div>
            <div class="steps" formArrayName="yearlyRules">
              @for (step of steps.controls; track step; let index = $index) {
                <div class="step" [formGroupName]="index">
                  <mat-form-field class="gender" appearance="outline">
                    <mat-label>{{ 'administration.leave.fields.gender' | translate }}</mat-label>
                    <mat-select formControlName="gender">
                      <mat-option value="">{{
                        'administration.leave.everyone' | translate
                      }}</mat-option>
                      @for (gender of genders; track gender) {
                        <mat-option [value]="gender">{{
                          'enums.Gender.' + gender | translate
                        }}</mat-option>
                      }
                    </mat-select>
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>{{
                      'administration.leave.fields.minServiceYears' | translate
                    }}</mat-label>
                    <input
                      matInput
                      type="number"
                      min="1"
                      max="50"
                      formControlName="minServiceYears"
                    />
                    @if (step.controls.minServiceYears.invalid) {
                      <mat-error>{{ 'administration.leave.serviceYears' | translate }}</mat-error>
                    }
                  </mat-form-field>
                  <mat-form-field appearance="outline">
                    <mat-label>{{
                      'administration.leave.fields.yearlyDays' | translate
                    }}</mat-label>
                    <input matInput inputmode="decimal" formControlName="yearlyDays" />
                    @if (step.controls.yearlyDays.hasError('required')) {
                      <mat-error>{{ 'validation.required' | translate }}</mat-error>
                    } @else if (step.controls.yearlyDays.hasError('pattern')) {
                      <mat-error>{{ 'administration.leave.halfDays' | translate }}</mat-error>
                    }
                  </mat-form-field>
                  <button
                    mat-icon-button
                    type="button"
                    [disabled]="steps.length === 1"
                    [attr.aria-label]="'administration.leave.removeRule' | translate"
                    (click)="removeStep(index)"
                  >
                    <mat-icon>delete</mat-icon>
                  </button>
                </div>
              }
            </div>
            <button
              class="add-step"
              mat-stroked-button
              type="button"
              [disabled]="steps.length >= 20"
              (click)="addStep()"
            >
              <mat-icon>add</mat-icon>
              {{ 'administration.leave.addRule' | translate }}
            </button>
          </section>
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
  styleUrl: './leave-type-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaveTypeDialog {
  protected readonly data = inject<LeaveTypeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<LeaveTypeDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly rule: BalanceRule | null = this.data.type?.balanceRule ?? null;
  protected readonly dayFields = ['daysPerMonth', 'carryOverCap'] as const;
  protected readonly genders = Object.values(GENDERS);
  protected readonly colors = LEAVE_TYPE_COLORS;
  protected readonly form = this.formBuilder.group({
    name: [this.data.type?.name ?? '', [required, Validators.maxLength(100)]],
    maxDaysPerRequest: [
      this.data.type?.maxDaysPerRequest ?? '',
      Validators.pattern(HALF_DAYS_PATTERN),
    ],
    paid: [this.data.type?.paid ?? true],
    attachmentsAllowed: [this.data.type?.attachmentsAllowed ?? false],
    color: [this.data.type?.color ?? DEFAULT_LEAVE_TYPE_COLOR],
    balanceRule: this.formBuilder.group({
      daysPerMonth: [
        this.rule?.daysPerMonth ?? '',
        [required, Validators.pattern(HALF_DAYS_PATTERN)],
      ],
      carryOverCap: [
        this.rule?.carryOverCap ?? '',
        [required, Validators.pattern(HALF_DAYS_PATTERN)],
      ],
      yearlyRules: this.formBuilder.array(
        (this.rule?.yearlyRules ?? []).map((step) =>
          this.createStep(toFormGender(step.gender), step.minServiceYears, step.yearlyDays),
        ),
      ),
    }),
  });

  protected get steps() {
    return this.form.controls.balanceRule.controls.yearlyRules;
  }

  constructor() {
    if (this.rule === null) {
      this.form.controls.balanceRule.disable();
    }
  }

  protected findColorName(code: string): string | undefined {
    return LEAVE_TYPE_COLORS.find((color) => color.code === code)?.name;
  }

  protected addStep(): void {
    this.steps.push(this.createStep('', 1, ''));
  }

  protected removeStep(index: number): void {
    this.steps.removeAt(index);
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const maxDays = toApiDays(value.maxDaysPerRequest);
    const rule = value.balanceRule;
    this.busy.set(true);
    this.data
      .save({
        name: value.name.trim(),
        maxDaysPerRequest: maxDays === '' ? null : maxDays,
        paid: value.paid,
        attachmentsAllowed: value.attachmentsAllowed,
        color: value.color,
        ...(this.rule === null
          ? {}
          : {
              balanceRule: {
                daysPerMonth: toApiDays(rule.daysPerMonth),
                carryOverCap: toApiDays(rule.carryOverCap),
                yearlyRules: rule.yearlyRules.map((step) => ({
                  gender: step.gender === '' ? null : step.gender,
                  minServiceYears: step.minServiceYears,
                  yearlyDays: toApiDays(step.yearlyDays),
                })),
              },
            }),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, {
            form: this.form,
            labelPrefix: 'administration.leave.fields.',
          });
        },
      });
  }

  private createStep(gender: Gender | '', minServiceYears: number, yearlyDays: string) {
    return this.formBuilder.group({
      gender: [gender],
      minServiceYears: [
        minServiceYears,
        [required, Validators.min(1), Validators.max(50), Validators.pattern(/^\d+$/)],
      ],
      yearlyDays: [yearlyDays, [required, Validators.pattern(HALF_DAYS_PATTERN)]],
    });
  }
}
