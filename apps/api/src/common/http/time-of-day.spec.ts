import { getMinuteOfDay, toMinutes, toTimeOfDay } from './time-of-day';

describe('time of day', () => {
  it('turns HH:mm into minutes and back', () => {
    expect(toMinutes('08:30')).toBe(510);
    expect(toTimeOfDay(510)).toBe('08:30');
    expect(toTimeOfDay(0)).toBe('00:00');
  });

  it('reads the minute of the day in Asia/Ho_Chi_Minh, dropping the seconds', () => {
    expect(getMinuteOfDay(new Date('2027-03-10T08:00:59+07:00'))).toBe(480);
    expect(getMinuteOfDay(new Date('2027-03-10T00:30:00+07:00'))).toBe(30);
    // Midnight in Vietnam is 17:00 UTC the day before.
    expect(getMinuteOfDay(new Date('2027-12-31T17:00:00Z'))).toBe(0);
    expect(getMinuteOfDay(new Date('2027-12-31T16:59:59Z'))).toBe(1439);
  });
});
