import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import { toAuthError, type AuthErrorCode } from '@app/core/auth/auth-error';
import { AuthService } from '@app/core/auth/auth.service';
import { IdleSignOut } from '@app/core/auth/idle-sign-out';
import { required } from '@app/shared/validators';
import { LoginCard } from '@app/features/login/components/login-card';
import { passwordRules, passwordsMatch } from '@app/features/login/models/password-rules';
import { getSafeReturnUrl } from '@app/features/login/models/return-url';

/** First login with a temporary password: the user sets their own password (AC-2.02). */
@Component({
  selector: 'app-new-password-page',
  imports: [
    Busy,
    LoginCard,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './new-password-page.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NewPasswordPage {
  private readonly auth = inject(AuthService);
  private readonly idle = inject(IdleSignOut);
  private readonly router = inject(Router);

  readonly returnUrl = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      password: ['', [required, passwordRules]],
      confirmPassword: ['', required],
    },
    { validators: passwordsMatch },
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<AuthErrorCode | null>(null);

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.auth.setNewPassword(this.form.getRawValue().password);
      this.idle.start();
      await this.router.navigateByUrl(getSafeReturnUrl(this.returnUrl()), { replaceUrl: true });
    } catch (error: unknown) {
      this.error.set(toAuthError(error).code);
    } finally {
      this.busy.set(false);
    }
  }
}
