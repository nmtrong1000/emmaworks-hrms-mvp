import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { DEFAULT_LANGUAGE, LANGUAGES, type Language } from './translation-loader';

export const LANGUAGE_COOKIE = 'lang';
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;

function isLanguage(value: string | undefined): value is Language {
  return LANGUAGES.some((language) => language === value);
}

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly document = inject(DOCUMENT);
  private readonly translate = inject(TranslateService);
  private readonly language = signal<Language>(DEFAULT_LANGUAGE);

  readonly current = this.language.asReadonly();

  async restore(): Promise<void> {
    const saved = this.document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith(`${LANGUAGE_COOKIE}=`))
      ?.slice(LANGUAGE_COOKIE.length + 1);
    await this.apply(isLanguage(saved) ? saved : DEFAULT_LANGUAGE);
  }

  async use(language: Language): Promise<void> {
    this.document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=${ONE_YEAR_SECONDS}; SameSite=Lax`;
    await this.apply(language);
  }

  private async apply(language: Language): Promise<void> {
    await firstValueFrom(this.translate.use(language));
    this.document.documentElement.lang = language;
    this.language.set(language);
  }
}
