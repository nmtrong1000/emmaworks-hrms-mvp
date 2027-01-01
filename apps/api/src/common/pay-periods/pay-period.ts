import {
  addDays,
  getLastDayOfMonth,
  getMonthAfter,
  getMonthBefore,
} from '@api/common/datetime/date';

/** `month` names the period: that of March ends in March. Both days are included. */
export interface PayPeriod {
  readonly month: string;
  readonly from: string;
  readonly to: string;
}

/** The day the periods end on, from the period of `fromMonth` on; null is the end of the month. */
export interface CutOff {
  readonly fromMonth: string;
  readonly cutOffDay: number | null;
}

function getPeriodEnd(month: string, cutOffs: readonly CutOff[]): string {
  const latest = cutOffs
    .filter(({ fromMonth }) => fromMonth <= month)
    .reduce<CutOff | null>(
      (found, cutOff) => (found === null || cutOff.fromMonth > found.fromMonth ? cutOff : found),
      null,
    );
  const cutOffDay = latest?.cutOffDay ?? null;
  return cutOffDay === null
    ? getLastDayOfMonth(month)
    : `${month}-${String(cutOffDay).padStart(2, '0')}`;
}

/** Starts the day after the period before it, so no day is missed or counted twice. */
export function getPayPeriod(month: string, cutOffs: readonly CutOff[]): PayPeriod {
  return {
    month,
    from: addDays(getPeriodEnd(getMonthBefore(month), cutOffs), 1),
    to: getPeriodEnd(month, cutOffs),
  };
}

export function getNextPayPeriod(month: string, cutOffs: readonly CutOff[]): PayPeriod {
  return getPayPeriod(getMonthAfter(month), cutOffs);
}

export function findPayPeriodOn(day: string, cutOffs: readonly CutOff[]): PayPeriod {
  const period = getPayPeriod(day.slice(0, 7), cutOffs);
  return day <= period.to ? period : getNextPayPeriod(period.month, cutOffs);
}
