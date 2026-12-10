import { getDayStatus } from './day-status';

const SHIFT_START = 480; // 08:00

function record(checkIn: string, checkOut: string | null = null) {
  return {
    checkInAt: new Date(checkIn),
    checkOutAt: checkOut === null ? null : new Date(checkOut),
    shiftStartMinute: SHIFT_START,
  };
}

describe('day status', () => {
  it.each([
    [true, true, 'NOT_CHECKED_IN'],
    [true, false, 'ABSENT'],
    [false, true, 'OFF'],
    [false, false, 'OFF'],
  ])(
    'AC-5.07 a day with no check-in, working %s, today %s, is %s',
    (isWorkingDay, isToday, status) => {
      expect(getDayStatus({ isWorkingDay, isToday, record: null })).toEqual({
        status,
        late: false,
      });
    },
  );

  it('AC-5.06 a day with no check-out is working today and incomplete afterwards', () => {
    const facts = { isWorkingDay: true, record: record('2027-03-10T08:00:00+07:00') };

    expect(getDayStatus({ ...facts, isToday: true }).status).toBe('WORKING');
    expect(getDayStatus({ ...facts, isToday: false }).status).toBe('INCOMPLETE');
  });

  it('AC-5.05 late is after the shift start, to the minute, and never on a rest day', () => {
    const late = record('2027-03-10T08:01:00+07:00', '2027-03-10T17:00:00+07:00');

    expect(getDayStatus({ isWorkingDay: true, isToday: false, record: late })).toEqual({
      status: 'PRESENT',
      late: true,
    });
    expect(getDayStatus({ isWorkingDay: false, isToday: false, record: late }).late).toBe(false);
  });
});
