import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import type { Observable } from 'rxjs';
import { ACCOUNT_LANGUAGES } from '@app/core/api/enums';
import { Person } from '@app/shared/components/person';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { required } from '@app/shared/validators';
import type { AccountLanguage } from '@app/features/employees/models/employee';

export interface InviteEmployeeDialogData {
  readonly fullName: string;
  readonly workEmail: string;
  readonly send: (language: AccountLanguage) => Observable<unknown>;
}

@Component({
  selector: 'app-invite-employee-dialog',
  host: { class: 'dialog-small' },
  imports: [
    Busy,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatSelectModule,
    Person,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form [formGroup]="form" (ngSubmit)="send()">
      <h2 mat-dialog-title>{{ 'employees.invitation.title' | translate }}</h2>
      <mat-dialog-content>
        <div class="form">
          <app-person [name]="data.fullName" [detail]="data.workEmail" />
          <mat-form-field appearance="outline">
            <mat-label>{{ 'employees.invitation.language' | translate }}</mat-label>
            <mat-select formControlName="language">
              @for (language of languages; track language) {
                <mat-option [value]="language">
                  {{ 'enums.Language.' + language | translate }}
                </mat-option>
              }
            </mat-select>
            <mat-error [appServerError]="form.controls.language" />
          </mat-form-field>
        </div>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
          {{ 'common.actions.cancel' | translate }}
        </button>
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'employees.invitation.confirm' | translate }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styleUrl: './invite-employee-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InviteEmployeeDialog {
  protected readonly data = inject<InviteEmployeeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<InviteEmployeeDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  protected readonly busy = signal(false);
  protected readonly languages = Object.values(ACCOUNT_LANGUAGES);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    language: this.formBuilder.control<AccountLanguage>(ACCOUNT_LANGUAGES.VI, required),
  });

  protected send(): void {
    this.busy.set(true);
    this.data
      .send(this.form.controls.language.value)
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
}
