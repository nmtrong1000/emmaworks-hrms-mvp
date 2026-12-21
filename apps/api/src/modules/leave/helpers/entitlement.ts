import { Gender } from '@api/generated/prisma/enums';
import type { LeavePolicyValues } from '@api/modules/leave/leave-type.queries';
import { HALF_DAYS_PATTERN, toHalfDays } from './leave-days';

// Type aliases, not interfaces: Prisma takes them as JSON input.
export type YearlyLeaveRule = {
  readonly gender: Gender | null;
  readonly minServiceYears: number;
  readonly yearlyDays: string;
};

export type BalanceRule = {
  readonly daysPerMonth: string;
  readonly carryOverCap: string;
  readonly yearlyRules: readonly YearlyLeaveRule[];
};

const GENDERS: readonly string[] = Object.values(Gender);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDays(value: unknown): value is string {
  return typeof value === 'string' && HALF_DAYS_PATTERN.test(value);
}

function isGender(value: unknown): value is Gender {
  return typeof value === 'string' && GENDERS.includes(value);
}

function readYearlyRule(value: unknown): YearlyLeaveRule {
  if (
    !isRecord(value) ||
    !(value['gender'] === null || isGender(value['gender'])) ||
    typeof value['minServiceYears'] !== 'number' ||
    !isDays(value['yearlyDays'])
  ) {
    throw new Error('A yearly leave rule in leave_types.balance_rule is malformed');
  }
  return {
    gender: value['gender'],
    minServiceYears: value['minServiceYears'],
    yearlyDays: value['yearlyDays'],
  };
}

export function readBalanceRule(value: unknown): BalanceRule | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (
    !isRecord(value) ||
    !isDays(value['daysPerMonth']) ||
    !isDays(value['carryOverCap']) ||
    !Array.isArray(value['yearlyRules'])
  ) {
    throw new Error('leave_types.balance_rule is malformed');
  }
  return {
    daysPerMonth: value['daysPerMonth'],
    carryOverCap: value['carryOverCap'],
    yearlyRules: value['yearlyRules'].map(readYearlyRule),
  };
}

export function findBalanceRuleProblem(rule: BalanceRule): string | null {
  if (toHalfDays(rule.daysPerMonth) === 0) {
    return 'Days per month are more than 0';
  }
  if (rule.yearlyRules.some((step) => toHalfDays(step.yearlyDays) === 0)) {
    return 'Yearly days are more than 0';
  }
  const keys = rule.yearlyRules.map((step) => `${step.gender ?? '*'}/${step.minServiceYears}`);
  if (new Set(keys).size !== keys.length) {
    return 'Two yearly rules have the same gender and service';
  }
  const uncovered = Object.values(Gender).filter(
    (gender) =>
      !rule.yearlyRules.some(
        (step) => step.minServiceYears === 1 && (step.gender === null || step.gender === gender),
      ),
  );
  if (uncovered.length > 0) {
    return 'Every gender needs a yearly rule from 1 year of service';
  }
  return null;
}

export interface EntitlementBasis {
  readonly gender: Gender | null;
  readonly officialStartDate: string | null;
}

/**
 * Service is measured on 1 January. Under 1 year, the days of every counted month are granted at
 * once.
 */
export function calculateEntitlement(
  basis: EntitlementBasis,
  year: number,
  policy: LeavePolicyValues,
): number | null {
  const { gender, officialStartDate } = basis;
  if (officialStartDate === null) {
    return null;
  }
  const serviceYears = countServiceYears(officialStartDate, `${year}-01-01`);
  if (serviceYears >= 1) {
    return findYearlyHalfDays(gender, serviceYears, policy);
  }
  const firstMonth = getFirstCountedMonth(officialStartDate);
  const months = countMonths(firstMonth, `${year}-01`, `${year}-12`);
  return months * policy.halfDaysPerMonth;
}

/** The yearly amount × full months / 12, rounded down to a half day. */
export function calculateEntitlementUntil(
  basis: EntitlementBasis,
  lastWorkingDay: string,
  policy: LeavePolicyValues,
): number | null {
  const { gender, officialStartDate } = basis;
  if (officialStartDate === null) {
    return null;
  }
  const year = Number(lastWorkingDay.slice(0, 4));
  const lastMonth = getLastFullMonth(lastWorkingDay);
  const serviceYears = countServiceYears(officialStartDate, `${year}-01-01`);
  if (serviceYears >= 1) {
    const yearly = findYearlyHalfDays(gender, serviceYears, policy);
    const months = countMonths(`${year}-01`, `${year}-01`, lastMonth);
    return yearly === null ? null : roundDownToHalfDay((yearly * months) / 12);
  }
  const months = countMonths(getFirstCountedMonth(officialStartDate), `${year}-01`, lastMonth);
  return months * policy.halfDaysPerMonth;
}

/** Half days are whole numbers, so rounding down to a half day is rounding down. */
export function roundDownToHalfDay(halfDays: number): number {
  return Math.floor(halfDays + 1e-9);
}

export function calculateCarryOver(unusedHalfDays: number, capHalfDays: number): number {
  return Math.min(capHalfDays, Math.max(0, unusedHalfDays));
}

/** At the same service step, a rule for the employee's gender wins over one for everyone. */
function findYearlyHalfDays(
  gender: Gender | null,
  serviceYears: number,
  policy: LeavePolicyValues,
): number | null {
  const fitting = policy.yearlyRules
    .filter(
      (rule) =>
        rule.minServiceYears <= serviceYears && (rule.gender === null || rule.gender === gender),
    )
    .sort(
      (a, b) =>
        b.minServiceYears - a.minServiceYears ||
        Number(b.gender !== null) - Number(a.gender !== null),
    );
  return fitting[0]?.yearlyHalfDays ?? null;
}

function countServiceYears(officialStartDate: string, day: string): number {
  const years = Number(day.slice(0, 4)) - Number(officialStartDate.slice(0, 4));
  return day.slice(5) < officialStartDate.slice(5) ? years - 1 : years;
}

/** A start on the 1st counts its month; a later start counts from the next month. */
function getFirstCountedMonth(startDate: string): string {
  const month = startDate.slice(0, 7);
  return startDate.endsWith('-01') ? month : addMonths(month, 1);
}

/** The month of the last working day if it is the month's last day, else the month before. */
function getLastFullMonth(lastWorkingDay: string): string {
  const month = lastWorkingDay.slice(0, 7);
  const next = new Date(`${lastWorkingDay}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.getUTCDate() === 1 ? month : addMonths(month, -1);
}

function countMonths(first: string, from: string, to: string): number {
  const start = first > from ? first : from;
  const count = toMonthIndex(to) - toMonthIndex(start) + 1;
  return Math.max(0, count);
}

function toMonthIndex(month: string): number {
  const [year, number] = month.split('-').map(Number);
  return year * 12 + number - 1;
}

function addMonths(month: string, months: number): string {
  const index = toMonthIndex(month) + months;
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, '0')}`;
}
