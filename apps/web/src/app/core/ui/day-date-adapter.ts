import { Injectable } from '@angular/core';
import { NativeDateAdapter } from '@angular/material/core';

const DAY_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Dates in pickers are typed and shown as dd/MM/yyyy (docs/conventions/I18N.md), whatever the
 * UI language. Values are local dates at midnight.
 */
@Injectable()
export class DayDateAdapter extends NativeDateAdapter {
  override parse(value: unknown): Date | null {
    if (typeof value !== 'string' || value.trim() === '') {
      return null;
    }
    const match = DAY_PATTERN.exec(value.trim());
    if (match === null) {
      return this.invalid();
    }
    const [day, month, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
    const date = new Date(year, month - 1, day);
    return date.getDate() === day && date.getMonth() === month - 1 ? date : this.invalid();
  }

  override format(date: Date, displayFormat: object): string {
    // The calendar header ("THG 3 2027") keeps the default; the input shows dd/MM/yyyy.
    if ('year' in displayFormat && 'day' in displayFormat) {
      return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${String(date.getFullYear())}`;
    }
    return super.format(date, displayFormat);
  }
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
