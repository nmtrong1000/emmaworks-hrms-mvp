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
  styleUrl: './login-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginCard {
  /** Translation keys. */
  readonly heading = input.required<string>();
  readonly lead = input<string | null>(null);
}
