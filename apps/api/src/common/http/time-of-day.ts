import { COMPANY_TIME_ZONE } from './dates';

/** A time of day as `HH:mm`, 00:00 to 23:59. */
export const TIME_OF_DAY_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

/** `HH:mm` as minutes after midnight: "08:00" is 480. */
export function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Minutes after midnight as `HH:mm`: 480 is "08:00". */
export function toTimeOfDay(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

const MINUTE_FORMAT = new Intl.DateTimeFormat('en-GB', {
  timeZone: COMPANY_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** The minute of the company day of a moment, seconds dropped: 08:00:59 is 480. */
export function getMinuteOfDay(moment: Date): number {
  return toMinutes(MINUTE_FORMAT.format(moment));
}
