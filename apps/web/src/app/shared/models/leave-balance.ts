import type { components } from '@app/core/api/schema';
import type { Language } from '@app/core/i18n/translation-loader';

export type LeaveBalance = components['schemas']['LeaveBalanceDto'];

export function formatDays(days: string, language: Language): string {
  return language === 'vi' ? days.replace('.', ',') : days;
}

/** Granted and carried over days: what the used, pending and available days are taken from. */
export function getTotalDays({
  entitledDays,
  carriedOverDays,
}: Pick<LeaveBalance, 'entitledDays' | 'carriedOverDays'>): string {
  return String(Number(entitledDays) + Number(carriedOverDays));
}

/** The size of a part of the bar; days below zero take no room. */
export function toShare(days: string): number {
  return Math.max(0, Number(days));
}
