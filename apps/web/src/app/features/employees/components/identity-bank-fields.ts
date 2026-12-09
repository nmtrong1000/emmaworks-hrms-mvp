import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { ServerError } from '@app/shared/directives/server-error';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import {
  BANK_ACCOUNT_PATTERN,
  NATIONAL_ID_PATTERN,
  type PersonalDetails,
} from '@app/features/employees/models/employee';

/** The national ID and bank account controls, with the rules of PersonalDetailsDto in the API. */
export function createIdentityBankGroup(formBuilder: NonNullableFormBuilder) {
  return formBuilder.group({
    nationalIdNumber: ['', Validators.pattern(NATIONAL_ID_PATTERN)],
    nationalIdIssueDate: formBuilder.control<Date | null>(null),
    nationalIdIssuePlace: ['', Validators.maxLength(255)],
    bankName: ['', Validators.maxLength(100)],
    bankAccountNumber: ['', Validators.pattern(BANK_ACCOUNT_PATTERN)],
    bankAccountHolder: ['', Validators.maxLength(100)],
  });
}

export type IdentityBankGroup = ReturnType<typeof createIdentityBankGroup>;
type IdentityBankValue = ReturnType<IdentityBankGroup['getRawValue']>;
type IdentityBankDetails = Required<
  Pick<
    PersonalDetails,
    | 'nationalIdNumber'
    | 'nationalIdIssueDate'
    | 'nationalIdIssuePlace'
    | 'bankName'
    | 'bankAccountNumber'
    | 'bankAccountHolder'
  >
>;

function toText(value: string): string | null {
  return value.trim() === '' ? null : value.trim();
}

/** The form values as the API takes them: empty text is null. */
export function readIdentityBank(value: IdentityBankValue): IdentityBankDetails {
  return {
    nationalIdNumber: toText(value.nationalIdNumber),
    nationalIdIssueDate:
      value.nationalIdIssueDate === null ? null : toDay(value.nationalIdIssueDate),
    nationalIdIssuePlace: toText(value.nationalIdIssuePlace),
    bankName: toText(value.bankName),
    bankAccountNumber: toText(value.bankAccountNumber),
    bankAccountHolder: toText(value.bankAccountHolder),
  };
}

/** The values of a profile, for the form. */
export function writeIdentityBank(details: {
  readonly nationalIdNumber: string | null;
  readonly nationalIdIssueDate: string | null;
  readonly nationalIdIssuePlace: string | null;
  readonly bankName: string | null;
  readonly bankAccountNumber: string | null;
  readonly bankAccountHolder: string | null;
}): IdentityBankValue {
  return {
    nationalIdNumber: details.nationalIdNumber ?? '',
    nationalIdIssueDate:
      details.nationalIdIssueDate === null ? null : fromDay(details.nationalIdIssueDate),
    nationalIdIssuePlace: details.nationalIdIssuePlace ?? '',
    bankName: details.bankName ?? '',
    bankAccountNumber: details.bankAccountNumber ?? '',
    bankAccountHolder: details.bankAccountHolder ?? '',
  };
}

/** The "National ID card" and "Bank account" groups of a profile form (BRD 5.6). */
@Component({
  selector: 'app-identity-bank-fields',
  imports: [
    ServerError,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  template: `
    <ng-container [formGroup]="group()">
      <h3 class="form-group">{{ 'employees.form.identity' | translate }}</h3>
      <div class="form-grid">
        <mat-form-field>
          <mat-label>{{ 'employees.fields.nationalIdNumber' | translate }}</mat-label>
          <input
            matInput
            formControlName="nationalIdNumber"
            inputmode="numeric"
            maxlength="12"
            autocomplete="off"
          />
          @if (group().controls.nationalIdNumber.hasError('pattern')) {
            <mat-error>{{ 'validation.nationalId' | translate }}</mat-error>
          }
          <mat-error [appServerError]="group().controls.nationalIdNumber" />
        </mat-form-field>

        <mat-form-field>
          <mat-label>{{ 'employees.fields.nationalIdIssueDate' | translate }}</mat-label>
          <input matInput [matDatepicker]="issuePicker" formControlName="nationalIdIssueDate" />
          <mat-datepicker-toggle matIconSuffix [for]="issuePicker" />
          <mat-datepicker #issuePicker startView="multi-year" />
          <mat-hint>yyyy-MM-dd</mat-hint>
          @if (group().controls.nationalIdIssueDate.hasError('matDatepickerParse')) {
            <mat-error>{{ 'validation.date' | translate }}</mat-error>
          }
          <mat-error [appServerError]="group().controls.nationalIdIssueDate" />
        </mat-form-field>

        <mat-form-field>
          <mat-label>{{ 'employees.fields.nationalIdIssuePlace' | translate }}</mat-label>
          <input matInput formControlName="nationalIdIssuePlace" maxlength="255" />
          <mat-error [appServerError]="group().controls.nationalIdIssuePlace" />
        </mat-form-field>
      </div>

      <h3 class="form-group">{{ 'employees.form.bank' | translate }}</h3>
      <div class="form-grid">
        <mat-form-field>
          <mat-label>{{ 'employees.fields.bankName' | translate }}</mat-label>
          <input matInput formControlName="bankName" maxlength="100" />
          <mat-error [appServerError]="group().controls.bankName" />
        </mat-form-field>

        <mat-form-field>
          <mat-label>{{ 'employees.fields.bankAccountNumber' | translate }}</mat-label>
          <input
            matInput
            formControlName="bankAccountNumber"
            inputmode="numeric"
            maxlength="20"
            autocomplete="off"
          />
          @if (group().controls.bankAccountNumber.hasError('pattern')) {
            <mat-error>{{ 'validation.bankAccountNumber' | translate }}</mat-error>
          }
          <mat-error [appServerError]="group().controls.bankAccountNumber" />
        </mat-form-field>

        <mat-form-field>
          <mat-label>{{ 'employees.fields.bankAccountHolder' | translate }}</mat-label>
          <input matInput formControlName="bankAccountHolder" maxlength="100" />
          <mat-error [appServerError]="group().controls.bankAccountHolder" />
        </mat-form-field>
      </div>
    </ng-container>
  `,
  styles: `
    :host {
      display: contents;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IdentityBankFields {
  readonly group = input.required<IdentityBankGroup>();
}
