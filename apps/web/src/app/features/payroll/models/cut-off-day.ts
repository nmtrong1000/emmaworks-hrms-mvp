import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type CutOffDay = Schemas['CutOffDayDto'];
export type SaveCutOffDay = Schemas['SaveCutOffDayDto'];
export type CutOffPreview = Schemas['CutOffPreviewDto'];

/** Later days do not exist in every month; the end of the month is a choice of its own. */
export const CUT_OFF_DAYS: readonly number[] = Array.from({ length: 28 }, (_, index) => index + 1);

/** The one that counts in a period; null is the end of the month. */
export function findCutOffDay(cutOffs: readonly CutOffDay[], month: string): number | null {
  const latest = cutOffs
    .filter(({ fromMonth }) => fromMonth <= month)
    .sort((a, b) => b.fromMonth.localeCompare(a.fromMonth))
    .at(0);
  return latest?.cutOffDay ?? null;
}

/** The later changes that a change from `month` on replaces. */
export function listReplacedMonths(cutOffs: readonly CutOffDay[], month: string): string[] {
  return cutOffs
    .map(({ fromMonth }) => fromMonth)
    .filter((fromMonth) => fromMonth > month)
    .sort();
}
