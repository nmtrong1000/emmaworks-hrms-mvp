import { isLeapYear } from '@api/common/datetime/date';

function getBirthdayInYear(dateOfBirth: string, year: string): string {
  const monthAndDay = dateOfBirth.slice(5);
  return monthAndDay === '02-29' && !isLeapYear(Number(year))
    ? `${year}-02-28`
    : `${year}-${monthAndDay}`;
}

export function listBirthdays(dateOfBirth: string, from: string, to: string): string[] {
  const years = new Set([from.slice(0, 4), to.slice(0, 4)]);
  return [...years]
    .map((year) => getBirthdayInYear(dateOfBirth, year))
    .filter((birthday) => from <= birthday && birthday <= to);
}
