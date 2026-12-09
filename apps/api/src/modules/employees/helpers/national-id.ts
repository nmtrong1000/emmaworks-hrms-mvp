import type { Gender } from '@api/generated/prisma/enums';

/** 12 digits (Decree 137/2015, Art. 13). */
export const NATIONAL_ID_PATTERN = /^\d{12}$/;

/** What the profile says about the person, as `YYYY-MM-DD` and gender. */
export interface NationalIdHolder {
  readonly dateOfBirth: string | null;
  readonly gender: Gender | null;
}

/**
 * True when the number fits the holder (Circular 59/2021, Appendix III): the 4th digit holds the
 * century of birth and the gender (20th century: male 0, female 1; 21st: male 2, female 3; and so
 * on), the 5th and 6th digits the last two digits of the year of birth. A part the profile does
 * not give is not checked. The province code (digits 1 to 3) is not checked: it can be a country
 * code, and provinces merged in 2025 (docs/phases/P4_EMPLOYEE_SELF_SERVICE.md, DESIGN).
 */
export function isNationalIdOfHolder(number: string, holder: NationalIdHolder): boolean {
  if (!NATIONAL_ID_PATTERN.test(number)) {
    return false;
  }
  const centuryAndGender = Number(number[3]);
  const isFemaleCode = centuryAndGender % 2 === 1;
  if (holder.gender === 'MALE' && isFemaleCode) {
    return false;
  }
  if (holder.gender === 'FEMALE' && !isFemaleCode) {
    return false;
  }
  if (holder.dateOfBirth !== null) {
    const year = Number(holder.dateOfBirth.slice(0, 4));
    const centuryCode = (Math.floor(year / 100) - 19) * 2;
    if (centuryAndGender - (isFemaleCode ? 1 : 0) !== centuryCode) {
      return false;
    }
    if (number.slice(4, 6) !== String(year % 100).padStart(2, '0')) {
      return false;
    }
  }
  return true;
}

/** `******2345`: only the last 4 characters, for the audit log (BRD 5.6). */
export function maskLastFour(value: string | null): string | null {
  if (value === null) {
    return null;
  }
  return value.length <= 4 ? value : '*'.repeat(value.length - 4) + value.slice(-4);
}
