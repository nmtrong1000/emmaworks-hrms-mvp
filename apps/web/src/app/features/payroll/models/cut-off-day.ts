import type { components } from '@app/core/api/schema';
import { shiftDay, shiftMonth } from '@app/core/i18n/date-format';
import type { StatusTone } from '@app/shared/components/status-chip';
import type { PayPeriod } from '@app/shared/models/pay-period';

type Schemas = components['schemas'];

export type CutOffDay = Schemas['CutOffDayDto'];
export type SaveCutOffDay = Schemas['SaveCutOffDayDto'];
export type CutOffPreview = Schemas['CutOffPreviewDto'];

export type CutOffState = 'ENDED' | 'CURRENT' | 'PLANNED';

export const CUT_OFF_STATE_TONE: Readonly<Record<CutOffState, StatusTone>> = {
  ENDED: 'cancelled',
  CURRENT: 'approved',
  PLANNED: 'pending',
};

/** Later days do not exist in every month; the end of the month is a choice of its own. */
export const CUT_OFF_DAYS: readonly number[] = Array.from({ length: 28 }, (_, index) => index + 1);

function findCutOff(cutOffs: readonly CutOffDay[], month: string): CutOffDay | undefined {
  return cutOffs
    .filter(({ fromMonth }) => fromMonth <= month)
    .sort((a, b) => b.fromMonth.localeCompare(a.fromMonth))
    .at(0);
}

/** The one that counts in a period; null is the end of the month. */
export function findCutOffDay(cutOffs: readonly CutOffDay[], month: string): number | null {
  return findCutOff(cutOffs, month)?.cutOffDay ?? null;
}

function getPeriodEnd(month: string, cutOffs: readonly CutOffDay[]): string {
  const day = findCutOffDay(cutOffs, month);
  return day === null
    ? shiftDay(`${shiftMonth(month, 1)}-01`, -1)
    : `${month}-${String(day).padStart(2, '0')}`;
}

export function getPeriodBefore({ month, from }: PayPeriod, cutOffs: readonly CutOffDay[]) {
  return {
    month: shiftMonth(month, -1),
    from: shiftDay(getPeriodEnd(shiftMonth(month, -2), cutOffs), 1),
    to: shiftDay(from, -1),
  };
}

export function getPeriodAfter({ month, to }: PayPeriod, cutOffs: readonly CutOffDay[]) {
  const next = shiftMonth(month, 1);
  return { month: next, from: shiftDay(to, 1), to: getPeriodEnd(next, cutOffs) };
}

/** Oldest first, each with its state in the period of `month`. */
export function listCutOffStates(cutOffs: readonly CutOffDay[], month: string) {
  const current = findCutOff(cutOffs, month);
  return cutOffs
    .map((cutOff) => ({ ...cutOff, state: getCutOffState(cutOff, current, month) }))
    .sort((a, b) => a.fromMonth.localeCompare(b.fromMonth));
}

function getCutOffState(
  cutOff: CutOffDay,
  current: CutOffDay | undefined,
  month: string,
): CutOffState {
  if (cutOff.fromMonth > month) {
    return 'PLANNED';
  }
  return cutOff === current ? 'CURRENT' : 'ENDED';
}

/** The later changes that a change from `month` on replaces. */
export function listReplacedMonths(cutOffs: readonly CutOffDay[], month: string): string[] {
  return cutOffs
    .map(({ fromMonth }) => fromMonth)
    .filter((fromMonth) => fromMonth > month)
    .sort();
}
