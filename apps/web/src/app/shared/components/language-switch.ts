import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe } from '@ngx-translate/core';
import { LanguageService } from '../../core/i18n/language';
import { LANGUAGES } from '../../core/i18n/translation-loader';

/** Language menu of the top bar and the login pages (NFR-22). */
@Component({
  selector: 'app-language-switch',
  imports: [MatButtonModule, MatIconModule, MatMenuModule, TranslatePipe],
  template: `
    <button
      mat-button
      type="button"
      [matMenuTriggerFor]="languageMenu"
      [attr.aria-label]="'common.language.label' | translate"
    >
      <mat-icon>translate</mat-icon>
      {{ 'common.language.short.' + language.current() | translate }}
    </button>
    <mat-menu #languageMenu="matMenu" xPosition="before">
      @for (option of languages; track option) {
        <button
          mat-menu-item
          type="button"
          [attr.aria-current]="option === language.current()"
          (click)="language.use(option)"
        >
          {{ 'common.language.name.' + option | translate }}
        </button>
      }
    </mat-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LanguageSwitch {
  protected readonly language = inject(LanguageService);
  protected readonly languages = LANGUAGES;
}
