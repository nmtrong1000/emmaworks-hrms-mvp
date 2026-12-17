import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { TranslateLoader, TranslateParser, provideTranslateService } from '@ngx-translate/core';
import { MatIconRegistry } from '@angular/material/icon';
import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';
import { provideDateFormat } from './core/i18n/date-format';
import { LanguageService } from './core/i18n/language';
import { SingleBraceParser } from './core/i18n/single-brace-parser';
import { TranslatedTitleStrategy } from './core/i18n/translated-title-strategy';
import { DEFAULT_LANGUAGE, ModuleTranslationLoader } from './core/i18n/translation-loader';
import { ErrorReporter } from './core/monitoring/error-reporter';
import { ThemeService } from './core/ui/theme';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    { provide: ErrorHandler, useClass: ErrorReporter },
    provideZonelessChangeDetection(),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideRouter(routes, withComponentInputBinding()),
    { provide: TitleStrategy, useExisting: TranslatedTitleStrategy },
    provideDateFormat(),
    provideTranslateService({
      loader: { provide: TranslateLoader, useClass: ModuleTranslationLoader },
      parser: { provide: TranslateParser, useClass: SingleBraceParser },
      fallbackLang: DEFAULT_LANGUAGE,
      lang: DEFAULT_LANGUAGE,
    }),
    provideAppInitializer(() => {
      inject(ThemeService).restore();
      inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-rounded');
      return Promise.all([inject(LanguageService).restore(), inject(AuthService).restore()]);
    }),
  ],
};
