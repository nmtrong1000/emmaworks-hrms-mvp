import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageSwitch } from '../../../shared/components/language-switch';

/** Frame of the login pages: brand, language switch and a card with the page's form. */
@Component({
  selector: 'app-login-card',
  imports: [LanguageSwitch, MatCardModule, TranslatePipe],
  template: `
    <div class="page">
      <header class="top">
        <span class="brand">
          <span class="logo" aria-hidden="true">E</span>
          {{ 'common.appName' | translate }}
        </span>
        <app-language-switch />
      </header>
      <mat-card appearance="outlined" class="card">
        <mat-card-header>
          <mat-card-title
            ><h1>{{ heading() | translate }}</h1></mat-card-title
          >
        </mat-card-header>
        <mat-card-content>
          <ng-content />
        </mat-card-content>
      </mat-card>
    </div>
  `,
  styles: `
    .page {
      display: grid;
      align-content: start;
      justify-items: center;
      gap: 32px;
      min-height: 100dvh;
      padding: 16px;
      box-sizing: border-box;
      background: var(--mat-sys-surface-container-low);
    }
    .top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      max-width: 400px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 12px;
      font: var(--mat-sys-title-large);
    }
    .logo {
      display: grid;
      place-items: center;
      width: 36px;
      height: 36px;
      border-radius: 8px;
      background: var(--mat-sys-primary);
      color: var(--mat-sys-on-primary);
      font: var(--mat-sys-title-medium);
    }
    .card {
      width: 100%;
      max-width: 400px;
    }
    h1 {
      margin: 0 0 8px;
      font: var(--mat-sys-headline-small);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoginCard {
  /** Translation key of the page heading. */
  readonly heading = input.required<string>();
}
