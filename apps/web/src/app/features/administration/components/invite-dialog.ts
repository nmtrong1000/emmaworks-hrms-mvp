import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import type { Observable } from 'rxjs';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { Person } from '@app/shared/components/person';
import { email, required } from '@app/shared/validators';
import {
  type AccountLanguage,
  LANGUAGES,
  STAFF_ROLES,
  type StaffRole,
} from '@app/features/administration/models/account';

/** The profile to invite, or null to invite an Admin by email. */
export interface InviteDialogData {
  readonly employee: {
    readonly id: string;
    readonly fullName: string;
    readonly workEmail: string;
  } | null;
  /** Sends the invitation. */
  readonly send: (invitation: Invitation) => Observable<unknown>;
}

/** What Admin filled in. */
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
 * email; the email language is picked here (AC-3.03, AC-3.04). Closes with `true` once sent.
 */
@Component({
  selector: 'app-invite-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    ServerError,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    Person,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './invite-dialog.html',
  styleUrl: './invite-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InviteDialog {
  private readonly dialogRef = inject<MatDialogRef<InviteDialog, true>>(MatDialogRef);
  private readonly data = inject<InviteDialogData>(MAT_DIALOG_DATA);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly employee = this.data.employee;
  protected readonly busy = signal(false);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly languages = LANGUAGES;
  protected readonly roles = STAFF_ROLES;

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly employeeForm = this.formBuilder.group({
    role: this.formBuilder.control<StaffRole>('EMPLOYEE', required),
    language: this.formBuilder.control<AccountLanguage>('VI', required),
  });
  protected readonly adminForm = this.formBuilder.group({
    email: ['', [required, email, Validators.maxLength(254)]],
    language: this.formBuilder.control<AccountLanguage>('VI', required),
  });

  protected send(): void {
    const form = this.employee === null ? this.adminForm : this.employeeForm;
    if (form.invalid) {
      form.markAllAsTouched();
      return;
    }
    let invitation: Invitation;
    if (this.employee !== null) {
      invitation = {
        kind: 'employee',
        employeeId: this.employee.id,
        ...this.employeeForm.getRawValue(),
      };
    } else {
      const { email, language } = this.adminForm.getRawValue();
      invitation = { kind: 'admin', email: email.trim().toLowerCase(), language };
    }
    this.busy.set(true);
    this.data
      .send(invitation)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: form });
        },
      });
  }
}
