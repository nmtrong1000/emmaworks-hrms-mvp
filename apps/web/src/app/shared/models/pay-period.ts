import type { components } from '@app/core/api/schema';
import { listMonths, shiftMonth } from '@app/core/i18n/date-format';

export type PayPeriod = components['schemas']['PayPeriodDto'];

const PERIODS_AHEAD = 11;

/** The periods a change may start with, up to a year from the current one. */
export function listStartPeriods(first: string, current: string): string[] {
  return listMonths(first, shiftMonth(current, PERIODS_AHEAD));
}
