import { Pipe, type PipeTransform, inject } from '@angular/core';
import { LanguageService } from './language';
import type { Language } from './translation-loader';

const FORMATS: Readonly<Record<Language, Intl.NumberFormat>> = {
  vi: new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }),
  en: new Intl.NumberFormat('en-US', { style: 'currency', currency: 'VND' }),
};

/** `amount` is whole VND as the API sends it, such as "12000000". */
export function formatMoney(amount: string, language: Language): string {
  return FORMATS[language].format(Number(amount));
}

/** Accepts thousands separators: "12.000.000" is 12000000. */
export function readAmount(text: string): string {
  return text.replace(/[.,\s]/g, '');
}

/** The typed amount for `money`, to show how it is read; null when it is no number. */
export function readShownAmount(text: string): string | null {
  const amount = readAmount(text);
  return /^\d+$/.test(amount) ? amount : null;
}

// Not pure: the text changes with the language, which is no argument of the pipe.
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly language = inject(LanguageService);

  transform(amount: string): string {
    return formatMoney(amount, this.language.current());
  }
}
