import { ChangeDetectionStrategy, Component, inject, input, signal } from '@angular/core';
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
import { IdleSignOut } from '@app/core/auth/idle-sign-out';
import { email, required } from '@app/shared/validators';
import { LoginCard } from '@app/features/login/components/login-card';
import { getSafeReturnUrl } from '@app/features/login/models/return-url';

/** Login with email and password (AC-2.01). */
@Component({
  selector: 'app-login-page',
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
  templateUrl: './login-page.html',
  styleUrl: './login-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly idle = inject(IdleSignOut);
  private readonly router = inject(Router);

  /** Query parameters. */
  readonly returnUrl = input<string>();
  /** `idle`: signed out after 30 minutes without activity (AC-2.06). `reset`: password changed. */
  readonly reason = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [required, email]],
    password: ['', required],
  });
  protected readonly busy = signal(false);
  protected readonly isPasswordShown = signal(false);
  protected readonly error = signal<AuthErrorCode | null>(null);

  protected async submit(): Promise<void> {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { email, password } = this.form.getRawValue();
    try {
      const result = await this.auth.signIn(email.trim(), password);
      if (result === 'NEW_PASSWORD_REQUIRED') {
        await this.router.navigate(['/login', 'new-password'], {
          queryParams: { returnUrl: this.returnUrl() },
        });
        return;
      }
      this.idle.start();
      await this.router.navigateByUrl(getSafeReturnUrl(this.returnUrl()), { replaceUrl: true });
    } catch (error: unknown) {
      this.error.set(toAuthError(error).code);
      this.form.controls.password.reset();
    } finally {
      this.busy.set(false);
    }
  }
}
