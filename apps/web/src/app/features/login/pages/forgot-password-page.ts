import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { Busy } from '@app/shared/directives/busy';
import { toAuthError, type AuthErrorCode } from '@app/core/auth/auth-error';
import { AuthService } from '@app/core/auth/auth.service';
import { email, required } from '@app/shared/validators';
import { LoginCard } from '@app/features/login/components/login-card';
import {
  passwordRules,
  passwordsMatch,
  resetCode,
} from '@app/features/login/models/password-rules';

/** Forgotten password: a code by email, then a new password (AC-2.03). */
@Component({
  selector: 'app-forgot-password-page',
  imports: [
    Busy,
    LoginCard,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    ReactiveFormsModule,
    RouterLink,
    TranslatePipe,
  ],
  templateUrl: './forgot-password-page.html',
  styleUrl: './login.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForgotPasswordPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly step = signal<'email' | 'code'>('email');
  protected readonly busy = signal(false);
  protected readonly error = signal<AuthErrorCode | null>(null);

  protected readonly emailForm = this.formBuilder.group({
    email: ['', [required, email]],
  });
  protected readonly resetForm = this.formBuilder.group(
    {
      code: ['', [required, resetCode]],
      password: ['', [required, passwordRules]],
      confirmPassword: ['', required],
    },
    { validators: passwordsMatch },
  );

  protected async sendCode(): Promise<void> {
    if (this.emailForm.invalid || this.busy()) {
      this.emailForm.markAllAsTouched();
      return;
    }
    await this.run(async () => {
      await this.auth.requestPasswordReset(this.getEmailAddress());
      this.step.set('code');
    });
  }

  protected async resetPassword(): Promise<void> {
    if (this.resetForm.invalid || this.busy()) {
      this.resetForm.markAllAsTouched();
      return;
    }
    const { code, password } = this.resetForm.getRawValue();
    await this.run(async () => {
      await this.auth.confirmPasswordReset(this.getEmailAddress(), code, password);
      await this.router.navigate(['/login'], { queryParams: { reason: 'reset' } });
    });
  }

  protected getEmailAddress(): string {
    return this.emailForm.getRawValue().email.trim();
  }

  private async run(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await action();
    } catch (error: unknown) {
      this.error.set(toAuthError(error).code);
    } finally {
      this.busy.set(false);
    }
  }
}
