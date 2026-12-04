import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageSwitch } from '@app/shared/components/language-switch';

/**
 * Frame of the login pages (docs/ui-mockup.html): a centered card with brand, heading and form,
 * and the language switch in its top right corner.
 */
@Component({
  selector: 'app-login-card',
  imports: [LanguageSwitch, TranslatePipe],
  template: `
    <div class="page">
      <section class="card">
        <div class="language"><app-language-switch /></div>
        <div class="brand">
          <span class="logo" aria-hidden="true">E</span>
          {{ 'common.appName' | translate }}
        </div>
        <h1>{{ heading() | translate }}</h1>
        @if (lead(); as lead) {
          <p class="lead">{{ lead | translate }}</p>
        }
        <ng-content />
      </section>
    </div>
  `,
  styles: `
    .page {
      display: grid;
      place-items: center;
      min-height: 100dvh;
      padding: 32px 16px;
      box-sizing: border-box;
      background: var(--mat-sys-surface-container-low);
    }
    .card {
      position: relative;
      width: 100%;
      max-width: 400px;
      padding: 32px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 12px;
      background: var(--mat-sys-surface);
      box-sizing: border-box;
    }
    .brand {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 12px;
      margin-bottom: 24px;
      font: var(--mat-sys-title-medium);
      font-weight: 700;
    }
    .logo {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 8px;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      font-weight: 700;
    }
    h1 {
      margin: 0 0 4px;
      text-align: center;
      font: var(--mat-sys-headline-small);
    }
    .lead {
      margin: 0 0 24px;
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
    }
    .language {
      position: absolute;
      top: 8px;
      right: 8px;
    }
    @media (max-width: 599px) {
      .card {
        padding: 24px 16px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginCard {
  /** Translation keys. */
  readonly heading = input.required<string>();
  readonly lead = input<string | null>(null);
}
