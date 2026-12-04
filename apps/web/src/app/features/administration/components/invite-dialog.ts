import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { email, required } from '@app/shared/validators';
import {
  type AccountLanguage,
  LANGUAGES,
  STAFF_ROLES,
  type StaffRole,
} from '@app/features/administration/models/account';

type InviteKind = 'employee' | 'admin';

/** An active employee whose profile has no account yet. */
export interface InviteCandidate {
  readonly id: string;
  readonly fullName: string;
  readonly workEmail: string;
}

export interface InviteDialogData {
  readonly candidates: readonly InviteCandidate[];
}

/** What Admin filled in; the page sends the invitation. */
export type Invitation =
  | {
      readonly kind: 'employee';
      readonly employeeId: string;
      readonly role: StaffRole;
      readonly language: AccountLanguage;
    }
  | { readonly kind: 'admin'; readonly email: string; readonly language: AccountLanguage };

/**
 * Admin invites an employee whose profile has no account, as HR or Employee, or an Admin by
 * email; the email language is picked here (AC-3.03, AC-3.04). Closes with what was filled in.
 */
@Component({
  selector: 'app-invite-dialog',
  imports: [
    MatButtonModule,
    MatButtonToggleModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './invite-dialog.html',
  styles: `
    .form {
      display: grid;
      gap: var(--form-field-gap);
      min-width: min(420px, 80vw);
    }
    .kind {
      margin-bottom: 16px;
    }
    .error {
      color: var(--mat-sys-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InviteDialog {
  private readonly dialogRef = inject<MatDialogRef<InviteDialog, Invitation>>(MatDialogRef);
  protected readonly candidates = inject<InviteDialogData>(MAT_DIALOG_DATA).candidates;

  protected readonly languages = LANGUAGES;
  protected readonly roles = STAFF_ROLES;
  protected readonly kind = signal<InviteKind>('employee');

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly employeeForm = this.formBuilder.group({
    employeeId: ['', required],
    role: this.formBuilder.control<StaffRole>('EMPLOYEE', required),
    language: this.formBuilder.control<AccountLanguage>('VI', required),
  });
  protected readonly adminForm = this.formBuilder.group({
    email: ['', [required, email, Validators.maxLength(254)]],
    language: this.formBuilder.control<AccountLanguage>('VI', required),
  });

  protected setKind(kind: InviteKind): void {
    this.kind.set(kind);
  }

  protected send(): void {
    const form = this.kind() === 'employee' ? this.employeeForm : this.adminForm;
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    if (this.kind() === 'employee') {
      this.dialogRef.close({ kind: 'employee', ...this.employeeForm.getRawValue() });
    } else {
      const { email, language } = this.adminForm.getRawValue();
      this.dialogRef.close({ kind: 'admin', email: email.trim().toLowerCase(), language });
    }
  }
}
