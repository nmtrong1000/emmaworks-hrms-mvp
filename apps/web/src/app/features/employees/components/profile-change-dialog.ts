import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import { ApiClient } from '@app/core/api/api-client';
import { AuthService } from '@app/core/auth/auth.service';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import {
  IdentityBankFields,
  createIdentityBankGroup,
  readIdentityBank,
  writeIdentityBank,
} from '@app/features/employees/components/identity-bank-fields';
import {
  CONTRACT_TYPES,
  type ContractType,
  GENDERS,
  type Gender,
  type OwnProfile,
  PHONE_PATTERN,
  type PersonalDetails,
} from '@app/features/employees/models/employee';
import type { ProfileChangeRequest } from '@app/features/employees/models/profile-change-request';

export interface ProfileChangeDialogData {
  readonly profile: OwnProfile;
}

function toText(value: string): string | null {
  return value.trim() === '' ? null : value.trim();
}

/**
 * The employee edits their personal details and sends them as a request (AC-4.05); an HR user
 * their contract too. Only the fields that differ from the profile are sent. Closes with the new
 * request.
 */
@Component({
  selector: 'app-profile-change-dialog',
  host: { class: 'dialog-large' },
  imports: [
    Busy,
    ServerError,
    IdentityBankFields,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()">
      <h2 mat-dialog-title>{{ 'employees.profile.requestTitle' | translate }}</h2>
      <mat-dialog-content class="form-card">
        <p class="muted hint">{{ 'employees.profile.requestHint' | translate }}</p>

        <h3 class="form-group">{{ 'employees.form.personal' | translate }}</h3>
        <div class="form-grid">
          <mat-form-field>
            <mat-label>{{ 'employees.fields.dateOfBirth' | translate }}</mat-label>
            <input matInput [matDatepicker]="birthPicker" formControlName="dateOfBirth" />
            <mat-datepicker-toggle matIconSuffix [for]="birthPicker" />
            <mat-datepicker #birthPicker startView="multi-year" />
            <mat-hint>yyyy-MM-dd</mat-hint>
            @if (form.controls.dateOfBirth.hasError('matDatepickerParse')) {
              <mat-error>{{ 'validation.date' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.dateOfBirth" />
          </mat-form-field>

          <mat-form-field>
            <mat-label>{{ 'employees.fields.gender' | translate }}</mat-label>
            <mat-select formControlName="gender">
              @for (gender of genders; track gender) {
                <mat-option [value]="gender">{{ 'enums.Gender.' + gender | translate }}</mat-option>
              }
            </mat-select>
            <mat-error [appServerError]="form.controls.gender" />
          </mat-form-field>

          <mat-form-field>
            <mat-label>{{ 'employees.fields.phone' | translate }}</mat-label>
            <input matInput type="tel" formControlName="phone" />
            @if (form.controls.phone.hasError('pattern')) {
              <mat-error>{{ 'validation.phone' | translate }}</mat-error>
            }
            <mat-error [appServerError]="form.controls.phone" />
          </mat-form-field>

          <mat-form-field class="span-3">
            <mat-label>{{ 'employees.fields.address' | translate }}</mat-label>
            <input matInput formControlName="address" maxlength="255" />
            <mat-error [appServerError]="form.controls.address" />
          </mat-form-field>
        </div>

        <app-identity-bank-fields [group]="form.controls.identityBank" />
        @if (isHr) {
          <h3 class="form-group">{{ 'employees.form.contract' | translate }}</h3>
          <div class="form-grid">
            <mat-form-field>
              <mat-label>{{ 'employees.fields.startDate' | translate }}</mat-label>
              <input matInput [matDatepicker]="startPicker" formControlName="startDate" />
              <mat-datepicker-toggle matIconSuffix [for]="startPicker" />
              <mat-datepicker #startPicker />
              <mat-hint>yyyy-MM-dd</mat-hint>
              @if (form.controls.startDate.hasError('matDatepickerParse')) {
                <mat-error>{{ 'validation.date' | translate }}</mat-error>
              }
              @if (form.controls.startDate.hasError('required')) {
                <mat-error>{{ 'validation.required' | translate }}</mat-error>
              }
              <mat-error [appServerError]="form.controls.startDate" />
            </mat-form-field>
            <mat-form-field>
              <mat-label>{{ 'employees.fields.contractType' | translate }}</mat-label>
              <mat-select formControlName="contractType">
                @for (type of contractTypes; track type) {
                  <mat-option [value]="type">{{
                    'enums.ContractType.' + type | translate
                  }}</mat-option>
                }
              </mat-select>
              <mat-error [appServerError]="form.controls.contractType" />
            </mat-form-field>
            @if (form.controls.contractType.value !== 'PROBATION') {
              <mat-form-field>
                <mat-label>{{ 'employees.fields.officialStartDate' | translate }}</mat-label>
                <input
                  matInput
                  [matDatepicker]="officialPicker"
                  formControlName="officialStartDate"
                />
                <mat-datepicker-toggle matIconSuffix [for]="officialPicker" />
                <mat-datepicker #officialPicker />
                <mat-hint>yyyy-MM-dd</mat-hint>
                @if (form.controls.officialStartDate.hasError('matDatepickerParse')) {
                  <mat-error>{{ 'validation.date' | translate }}</mat-error>
                }
                <mat-error [appServerError]="form.controls.officialStartDate" />
              </mat-form-field>
            }
          </div>
        }
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'employees.profile.submit' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './profile-change-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileChangeDialog {
  private readonly data = inject<ProfileChangeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<ProfileChangeDialog, ProfileChangeRequest>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly genders = GENDERS;
  protected readonly contractTypes = CONTRACT_TYPES;
  /** Only HR asks to change their own contract. */
  protected readonly isHr = inject(AuthService).user()?.role === 'HR';
  protected readonly busy = signal(false);
  private readonly errorToast = inject(FormErrorToast);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    dateOfBirth: this.formBuilder.control<Date | null>(
      this.data.profile.dateOfBirth === null ? null : fromDay(this.data.profile.dateOfBirth),
    ),
    gender: this.formBuilder.control<Gender | ''>(this.data.profile.gender ?? ''),
    phone: [this.data.profile.phone ?? '', Validators.pattern(PHONE_PATTERN)],
    address: [this.data.profile.address ?? '', Validators.maxLength(255)],
    identityBank: createIdentityBankGroup(this.formBuilder),
    startDate: this.formBuilder.control<Date | null>(fromDay(this.data.profile.startDate), {
      validators: [(control) => Validators.required(control)],
    }),
    contractType: this.formBuilder.control<ContractType>(this.data.profile.contractType),
    officialStartDate: this.formBuilder.control<Date | null>(
      this.data.profile.officialStartDate === null
        ? null
        : fromDay(this.data.profile.officialStartDate),
    ),
  });

  constructor() {
    this.form.controls.identityBank.setValue(writeIdentityBank(this.data.profile));
  }

  protected submit(): void {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    const body = this.listChanges();
    if (Object.keys(body).length === 0) {
      this.errorToast.showKey('errors.EMPLOYEES_CHANGE_REQUEST_EMPTY');
      return;
    }
    this.busy.set(true);
    this.api
      .post('/me/profile-change-requests', body)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (request) => {
          this.dialogRef.close(request);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.fields.' });
        },
      });
  }

  /** The fields whose value differs from the profile. */
  private listChanges(): PersonalDetails {
    const value = this.form.getRawValue();
    // A gender cannot be taken away: an empty one is no change.
    const proposed: PersonalDetails = {
      dateOfBirth: value.dateOfBirth === null ? null : toDay(value.dateOfBirth),
      ...(value.gender === '' ? {} : { gender: value.gender }),
      phone: toText(value.phone),
      address: toText(value.address),
      ...readIdentityBank(value.identityBank),
      ...(this.isHr && value.startDate !== null
        ? {
            startDate: toDay(value.startDate),
            contractType: value.contractType,
            officialStartDate:
              value.contractType === 'PROBATION' || value.officialStartDate === null
                ? null
                : toDay(value.officialStartDate),
          }
        : {}),
    };
    const profile = this.data.profile;
    const changes: Record<string, string | null> = {};
    for (const [field, newValue] of Object.entries(proposed)) {
      const oldValue: unknown = Reflect.get(profile, field);
      if (oldValue !== newValue) {
        changes[field] = newValue;
      }
    }
    return changes;
  }
}
