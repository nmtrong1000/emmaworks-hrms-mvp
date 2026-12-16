import { getMinuteOfDay, toMinutes, toTimeOfDay } from './time';

describe('toMinutes', () => {
  describe('given a time in HH:mm', () => {
    it('when the time is 08:30, then it is minute 510', () => {
      const minutes = toMinutes('08:30');

      expect(minutes).toBe(510);
    });
  });
});

describe('toTimeOfDay', () => {
  describe('given a minute from 0 to 1439', () => {
    it.each([
      [510, '08:30'],
      [0, '00:00'],
    ])('when the minute is %i, then the time is %s', (minutes, time) => {
      const result = toTimeOfDay(minutes);

      expect(result).toBe(time);
    });
  });
});

describe('getMinuteOfDay', () => {
  describe('given the company is in Vietnam, at UTC+7', () => {
    it.each([
      ['2027-03-10T08:00:59+07:00', 480, 'the seconds dropped'],
      ['2027-03-10T00:30:00+07:00', 30, '00:30 in Vietnam'],
      ['2027-12-31T17:00:00Z', 0, 'midnight in Vietnam'],
      ['2027-12-31T16:59:59Z', 1439, 'the last minute of the day in Vietnam'],
    ])('when the moment is %s, then the minute is %i, %s', (moment, minute) => {
      const result = getMinuteOfDay(new Date(moment));

      expect(result).toBe(minute);
    });
  });
});
