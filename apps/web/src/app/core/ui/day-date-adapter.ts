import { Injectable, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NativeDateAdapter } from '@angular/material/core';
import { TranslateService } from '@ngx-translate/core';

/** Locale of month and weekday names in the calendar, by UI language. */
const CALENDAR_LOCALES: Readonly<Record<string, string>> = { vi: 'vi-VN', en: 'en-US' };

const DAY_PATTERN = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** A picked date as the API's calendar day `YYYY-MM-DD`. */
export function toDay(date: Date): string {
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The API's calendar day `YYYY-MM-DD` as a local date for a picker. */
export function fromDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/**
 * Dates in pickers are typed and shown as yyyy-MM-dd (ADR 0016), whatever the UI language.
 * Values are local dates at midnight. Month and weekday names follow the UI language.
 */
@Injectable()
export class DayDateAdapter extends NativeDateAdapter {
  private readonly translate = inject(TranslateService);

  constructor() {
    super();
    this.useLanguage(this.translate.getCurrentLang());
    this.translate.onLangChange.pipe(takeUntilDestroyed()).subscribe(({ lang }) => {
      this.useLanguage(lang);
    });
  }

  override parse(value: unknown): Date | null {
    if (typeof value !== 'string' || value.trim() === '') {
      return null;
    }
    const match = DAY_PATTERN.exec(value.trim());
    if (match === null) {
      return this.invalid();
    }
    const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const date = new Date(year, month - 1, day);
    return date.getDate() === day && date.getMonth() === month - 1 ? date : this.invalid();
  }

  override format(date: Date, displayFormat: object): string {
    // The calendar header ("THG 3 2027", "MAR 2027") keeps the default; the input shows yyyy-MM-dd.
    if ('year' in displayFormat && 'day' in displayFormat) {
      return toDay(date);
    }
    return super.format(date, displayFormat);
  }

  private useLanguage(language: string | null): void {
    const locale = language === null ? undefined : CALENDAR_LOCALES[language];
    if (locale !== undefined) {
      this.setLocale(locale);
    }
  }
}
