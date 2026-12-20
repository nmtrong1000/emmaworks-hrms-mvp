import { type DayLeave, type TimesheetDay, countDays, sumLeaves } from './timesheet';

const NOTHING = {
  workingDays: 0,
  publicHolidays: 0,
  workedHalfDays: 0,
  absentHalfDays: 0,
  incompleteHalfDays: 0,
  lateArrivals: 0,
  checkedInOnLeaveDates: [],
};

function buildRecord(date: string, checkIn: string, checkOut: string | null) {
  return {
    checkInAt: new Date(`${date}T${checkIn}:00+07:00`),
    checkOutAt: checkOut === null ? null : new Date(`${date}T${checkOut}:00+07:00`),
    shiftStartMinute: 480,
  };
}

function buildDay(date: string, fields: Partial<TimesheetDay> = {}): TimesheetDay {
  return { date, type: 'WORKING_DAY', record: null, leaveParts: [], ...fields };
}

describe('AC-10.01 the timesheet counts working days, days worked, late arrivals, absences and incomplete days', () => {
  describe('given the working day 2027-03-10 without leave, on an 08:00 shift', () => {
    const date = '2027-03-10';

    it.each([
      ['works 07:55 to 17:20', buildRecord(date, '07:55', '17:20'), { workedHalfDays: 2 }],
      ['works from 08:00', buildRecord(date, '08:00', '17:00'), { workedHalfDays: 2 }],
      [
        'works from 08:01',
        buildRecord(date, '08:01', '17:00'),
        { workedHalfDays: 2, lateArrivals: 1 },
      ],
      ['does not check in', null, { absentHalfDays: 2 }],
      ['does not check out', buildRecord(date, '07:55', null), { incompleteHalfDays: 2 }],
      [
        'is late and does not check out',
        buildRecord(date, '08:30', null),
        { incompleteHalfDays: 2, lateArrivals: 1 },
      ],
    ])('when An %s, then the day counts so', (_case, attendance, expected) => {
      const counts = countDays([buildDay(date, { record: attendance })]);

      expect(counts).toEqual({ ...NOTHING, workingDays: 1, ...expected });
    });
  });

  describe('given three working days: one worked, one absent, one without a check-out', () => {
    const days = [
      buildDay('2027-03-09'),
      buildDay('2027-03-10', { record: buildRecord('2027-03-10', '07:55', '17:20') }),
      buildDay('2027-03-11', { record: buildRecord('2027-03-11', '07:55', null) }),
    ];

    it('when they are counted, then each is added to its own total', () => {
      const counts = countDays(days);

      expect(counts).toEqual({
        ...NOTHING,
        workingDays: 3,
        workedHalfDays: 2,
        absentHalfDays: 2,
        incompleteHalfDays: 2,
      });
    });
  });
});

describe('AC-10.02 with a half-day leave, only the other half counts', () => {
  describe('given An is on leave on one half of 2027-03-10', () => {
    const date = '2027-03-10';

    it.each([
      [
        'works the afternoon after morning leave',
        'MORNING' as const,
        buildRecord(date, '13:30', '17:30'),
        { workedHalfDays: 1 },
      ],
      [
        'works the morning before afternoon leave',
        'AFTERNOON' as const,
        buildRecord(date, '07:55', '12:00'),
        { workedHalfDays: 1 },
      ],
      ['does not come the other half', 'MORNING' as const, null, { absentHalfDays: 1 }],
      [
        'does not check out the other half',
        'MORNING' as const,
        buildRecord(date, '13:30', null),
        { incompleteHalfDays: 1 },
      ],
    ])('when An %s, then half a day counts', (_case, part, attendance, expected) => {
      const counts = countDays([buildDay(date, { leaveParts: [part], record: attendance })]);

      expect(counts).toEqual({ ...NOTHING, workingDays: 1, ...expected });
    });

    it('when the other half has its own leave request, then nothing is worked or absent', () => {
      const counts = countDays([buildDay(date, { leaveParts: ['MORNING', 'AFTERNOON'] })]);

      expect(counts).toEqual({ ...NOTHING, workingDays: 1 });
    });
  });
});

describe('AC-10.10 full-day leave wins over a check-in and is flagged', () => {
  describe('given Bình is on full-day leave on 2027-03-10', () => {
    const date = '2027-03-10';

    it('when Bình does not check in, then nothing is worked, absent or flagged', () => {
      const counts = countDays([buildDay(date, { leaveParts: ['FULL_DAY'] })]);

      expect(counts).toEqual({ ...NOTHING, workingDays: 1 });
    });

    it.each([
      ['08:30 to 17:00', buildRecord(date, '08:30', '17:00')],
      ['08:30 without a check-out', buildRecord(date, '08:30', null)],
    ])('when Bình checks in %s, then the day is only flagged', (_case, attendance) => {
      const counts = countDays([buildDay(date, { leaveParts: ['FULL_DAY'], record: attendance })]);

      expect(counts).toEqual({ ...NOTHING, workingDays: 1, checkedInOnLeaveDates: [date] });
    });
  });
});

describe('AC-10.11 work on a rest day or public holiday is not a day worked', () => {
  describe('given An works 08:30 to 12:00', () => {
    it.each([
      ['Saturday 2027-03-13', '2027-03-13', 'REST_DAY' as const, 0],
      ['the holiday Thursday 2027-09-02', '2027-09-02', 'DAY_OFF' as const, 1],
    ])('when the day is %s, then it is not worked or late', (_case, date, type, holidays) => {
      const counts = countDays([
        buildDay(date, { type, record: buildRecord(date, '08:30', '12:00') }),
      ]);

      expect(counts).toEqual({ ...NOTHING, publicHolidays: holidays });
    });
  });
});

describe('AC-10.13 a day with approved morning leave is not a late arrival', () => {
  describe('given An checks in at 13:30 on an 08:00 shift', () => {
    const date = '2027-03-10';
    const attendance = buildRecord(date, '13:30', '17:30');

    it.each([
      ['in the morning', 'MORNING' as const, 0],
      ['in the afternoon', 'AFTERNOON' as const, 1],
    ])('when the leave is %s, then late arrivals are counted so', (_case, part, late) => {
      const counts = countDays([buildDay(date, { leaveParts: [part], record: attendance })]);

      expect(counts.lateArrivals).toBe(late);
    });
  });
});

describe('AC-10.14 public holidays count on Monday to Friday only', () => {
  describe('given a public holiday from Friday 2027-02-05 to Monday 2027-02-08', () => {
    const days = ['2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08'].map((date) =>
      buildDay(date, { type: 'DAY_OFF' }),
    );

    it('when they are counted, then the weekend is left out', () => {
      const counts = countDays(days);

      expect(counts).toEqual({ ...NOTHING, publicHolidays: 2 });
    });
  });
});

describe('AC-10.03 leave days are summed by leave type, on working days only', () => {
  const annual = { leaveTypeId: 'annual', leaveTypeName: 'Phép năm', paid: true };
  const unpaid = { leaveTypeId: 'unpaid', leaveTypeName: 'Nghỉ không lương', paid: false };
  const annualDay: DayLeave = { ...annual, part: 'FULL_DAY' };

  describe('given Bình is on annual leave from Friday 2027-03-12 to Monday 2027-03-15', () => {
    const days = [
      { type: 'WORKING_DAY' as const, leaves: [annualDay] },
      { type: 'REST_DAY' as const, leaves: [annualDay] },
      { type: 'REST_DAY' as const, leaves: [annualDay] },
      { type: 'WORKING_DAY' as const, leaves: [annualDay] },
    ];

    it('when the leave is summed, then it is 2 days of paid annual leave', () => {
      expect(sumLeaves(days)).toEqual([{ ...annual, halfDays: 4 }]);
    });

    it('when the Monday becomes a public holiday, then it is 1 day', () => {
      const withHoliday = [...days.slice(0, 3), { type: 'DAY_OFF' as const, leaves: [annualDay] }];

      expect(sumLeaves(withHoliday)).toEqual([{ ...annual, halfDays: 2 }]);
    });
  });

  describe('given a day with annual leave in the morning and unpaid leave in the afternoon', () => {
    const leaves: DayLeave[] = [
      { ...annual, part: 'MORNING' },
      { ...unpaid, part: 'AFTERNOON' },
    ];

    it('when the leave is summed, then each type has half a day', () => {
      expect(sumLeaves([{ type: 'WORKING_DAY', leaves }])).toEqual([
        { ...annual, halfDays: 1 },
        { ...unpaid, halfDays: 1 },
      ]);
    });
  });
});
