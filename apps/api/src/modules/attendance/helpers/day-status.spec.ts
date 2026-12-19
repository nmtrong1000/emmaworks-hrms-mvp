import { getDayStatus } from './day-status';

const SHIFT_START = 480;

function buildRecord(checkIn: string, checkOut: string | null = null) {
  return {
    checkInAt: new Date(checkIn),
    checkOutAt: checkOut === null ? null : new Date(checkOut),
    shiftStartMinute: SHIFT_START,
  };
}

describe('AC-5.07 a working day with no check-in is absent; other days are not', () => {
  describe('given a day with no check-in', () => {
    it.each([
      ['a working day, today', true, true, 'NOT_CHECKED_IN'],
      ['a working day, in the past', true, false, 'ABSENT'],
      ['a rest day, today', false, true, 'OFF'],
      ['a rest day, in the past', false, false, 'OFF'],
    ])(
      'when the day is %s with no check-in, then it is %s',
      (_case, isWorkingDay, isToday, status) => {
        const result = getDayStatus({ isWorkingDay, isToday, record: null });

        expect(result).toEqual({ status, late: false });
      },
    );
  });
});

describe('AC-5.06 a day with no check-out is incomplete once it is over', () => {
  describe('given a check-in at 08:00 and no check-out', () => {
    it.each([
      ['today', true, 'WORKING'],
      ['over', false, 'INCOMPLETE'],
    ])('when the day is %s, then it is %s', (_case, isToday, status) => {
      const checkedIn = buildRecord('2027-03-10T08:00:00+07:00');

      const result = getDayStatus({ isWorkingDay: true, isToday, record: checkedIn });

      expect(result.status).toBe(status);
    });
  });
});

describe('AC-5.05 a check-in after the shift start minute is late', () => {
  describe('given a check-in at 08:01 on an 08:00 shift', () => {
    const late = buildRecord('2027-03-10T08:01:00+07:00', '2027-03-10T17:00:00+07:00');

    it('when the day is a working day, then it is late', () => {
      const result = getDayStatus({ isWorkingDay: true, isToday: false, record: late });

      expect(result).toEqual({ status: 'PRESENT', late: true });
    });

    it('when the day is a rest day, then it is not late', () => {
      const result = getDayStatus({ isWorkingDay: false, isToday: false, record: late });

      expect(result.late).toBe(false);
    });
  });
});
