import type { Provider } from '@angular/core';
import { DateAdapter, MAT_DATE_LOCALE, provideNativeDateAdapter } from '@angular/material/core';
import { MAT_FORM_FIELD_DEFAULT_OPTIONS } from '@angular/material/form-field';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslatedPaginatorIntl } from '@app/core/i18n/paginator-intl';
import { DayDateAdapter } from './day-date-adapter';

/**
 * Material defaults of docs/ui-mockup.html: outlined fields, translated paginator, yyyy-MM-dd
 * dates. Given to the lazily loaded shell and login pages, so Material stays out of the
 * initial bundle; dialogs, created outside them, set `appearance="outline"` themselves.
 */
export const UI_PROVIDERS: Provider[] = [
  { provide: MAT_FORM_FIELD_DEFAULT_OPTIONS, useValue: { appearance: 'outline' } },
  { provide: MatPaginatorIntl, useClass: TranslatedPaginatorIntl },
  provideNativeDateAdapter(),
  { provide: DateAdapter, useClass: DayDateAdapter },
  { provide: MAT_DATE_LOCALE, useValue: 'vi-VN' },
];
