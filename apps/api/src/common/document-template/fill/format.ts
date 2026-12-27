import { ReadingConfig, doReadNumber } from 'read-vietnamese-number';
import { templateError } from '@api/common/document-template/errors/template-error';

export type Gender = 'male' | 'female';

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

// Input is checked, but the error has no value (no personal data). key is the catalog key
// of the field, when the caller knows it.
export function formatDate(value: string, key?: string): string {
  const match = DATE_PATTERN.exec(value);
  if (match === null) {
    throw templateError('FORMAT_BAD_DATE', { location: { key } });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  const isRealDate =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  if (!isRealDate) {
    throw templateError('FORMAT_IMPOSSIBLE_DATE', { location: { key } });
  }
  return `${match[3]}/${match[2]}/${match[1]}`;
}

function assertMoney(value: number, key: string | undefined): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw templateError('FORMAT_BAD_MONEY', { location: { key } });
  }
}

export function formatMoney(value: number, key?: string): string {
  assertMoney(value, key);
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatMoneyWords(value: number, key?: string): string {
  assertMoney(value, key);
  const config = new ReadingConfig();
  config.unit = ['đồng'];
  const words = doReadNumber(String(value), config);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function formatSalutation(gender: Gender): string {
  return gender === 'male' ? 'Ông' : 'Bà';
}

export function formatGender(gender: Gender): string {
  return gender === 'male' ? 'Nam' : 'Nữ';
}
