import {
  type CalendarLeave,
  type CalendarMonth,
  type CalendarWeek,
  buildWeeks,
  listLegendTypes,
} from './leave-calendar';

const HOLIDAYS: Readonly<Record<string, string>> = {
  '2027-09-02': 'Quốc khánh',
  '2027-09-03': 'Quốc khánh',
};
const MAKE_UP_DAYS: Readonly<Record<string, string>> = { '2027-09-11': 'Làm bù Quốc khánh' };

function listSeptemberDays(): CalendarMonth['days'] {
  return Array.from({ length: 35 }, (_item, index) => {
    const date = new Date(Date.UTC(2027, 7, 30 + index)).toISOString().slice(0, 10);
    if (date in HOLIDAYS) return { date, type: 'DAY_OFF' as const, name: HOLIDAYS[date] };
    if (date in MAKE_UP_DAYS) {
      return { date, type: 'WORKING_DAY' as const, name: MAKE_UP_DAYS[date] };
    }
    return {
      date,
      type: index % 7 > 4 ? ('REST_DAY' as const) : ('WORKING_DAY' as const),
      name: null,
    };
  });
}

function createLeave(
  employeeName: string,
  startDate: string,
  endDate: string,
  leaveType: CalendarLeave['leaveType'] = null,
): CalendarLeave {
  return {
    leaveRequestId: `${employeeName} ${startDate}`,
    employeeName,
    startDate,
    endDate,
    leaveType,
  };
}

function build(
  leaves: readonly CalendarLeave[],
  birthdays: CalendarMonth['birthdays'] = [],
): readonly CalendarWeek[] {
  return buildWeeks({
    month: '2027-09',
    days: listSeptemberDays(),
    leaves: [...leaves],
    birthdays,
  });
}

function describeBars(week: CalendarWeek): string[] {
  return week.bars.map(
    (bar) =>
      `${bar.event.name} ${String(bar.firstColumn)}-${String(bar.lastColumn)} row ${String(bar.row)}`,
  );
}

function findCell(weeks: readonly CalendarWeek[], date: string) {
  return weeks.flatMap(({ cells }) => cells).find((cell) => cell.date === date);
}

describe('AC-8.01 a leave is one bar over its working days', () => {
  describe('given the weeks of September 2027', () => {
    it('when nobody is off, then there are 5 weeks of 7 days', () => {
      const weeks = build([]);

      expect(weeks.map(({ cells }) => cells.length)).toEqual([7, 7, 7, 7, 7]);
    });

    it('when Chi is off from Wednesday to Friday, then one bar covers three days', () => {
      const weeks = build([createLeave('Chi', '2027-09-15', '2027-09-17')]);

      expect(describeBars(weeks[2])).toEqual(['Chi 3-5 row 1']);
    });

    it('when the leave runs over a weekend, then each week has its bar', () => {
      const weeks = build([createLeave('An', '2027-09-17', '2027-09-20')]);

      expect(describeBars(weeks[2])).toEqual(['An 5-5 row 1']);
      expect(describeBars(weeks[3])).toEqual(['An 1-1 row 1']);
    });

    it('when the leave started before the month, then its bar starts on the first day', () => {
      const weeks = build([createLeave('Hà', '2027-08-16', '2027-08-31')]);

      expect(describeBars(weeks[0])).toContain('Hà 1-2 row 1');
    });

    it('when a day is of October, then it is marked as outside the month', () => {
      const weeks = build([]);

      expect(findCell(weeks, '2027-09-30')?.inMonth).toBe(true);
      expect(findCell(weeks, '2027-10-01')?.inMonth).toBe(false);
    });
  });
});

describe('AC-8.03 a leave has the color of its type only when the type is known', () => {
  describe('given Bình is on sick leave, which is orange', () => {
    it.each([
      ['HR', { name: 'Nghỉ ốm', color: '#c25700' }, '#c25700'],
      ['an employee', null, '#0b6bcb'],
    ])('when %s opens the calendar, then the dot has the right color', (_who, type, color) => {
      const weeks = build([createLeave('Bình', '2027-09-15', '2027-09-15', type)]);

      expect(weeks[2].bars[0].event.color).toBe(color);
    });
  });
});

describe('AC-8.05 holidays and make-up days are on the calendar', () => {
  describe('given Quốc khánh on 2 and 3 September and a make-up day on Saturday 11', () => {
    it('when nobody is off, then the two holidays are one bar and the make-up day another', () => {
      const weeks = build([]);

      expect(describeBars(weeks[0])).toEqual(['Quốc khánh 4-5 row 1']);
      expect(describeBars(weeks[1])).toEqual(['Làm bù Quốc khánh 6-6 row 1']);
      expect(weeks[1].bars[0].event.kind).toBe('MAKE_UP_DAY');
    });

    it('when Minh is off from 1 to 6 September, then the holidays and weekend have no bar of Minh', () => {
      const weeks = build([createLeave('Minh', '2027-09-01', '2027-09-06')]);

      expect(describeBars(weeks[0])).toEqual(['Quốc khánh 4-5 row 1', 'Minh 3-3 row 1']);
      expect(describeBars(weeks[1])).toContain('Minh 1-1 row 1');
    });

    it('when Lan is off from 10 to 11 September, then the make-up day counts as off', () => {
      const weeks = build([createLeave('Lan', '2027-09-10', '2027-09-11')]);

      expect(describeBars(weeks[1])).toEqual(['Làm bù Quốc khánh 6-6 row 1', 'Lan 5-6 row 2']);
    });
  });
});

describe('AC-8.07 a day shows two events and counts the others', () => {
  const names = ['A', 'B', 'C', 'D', 'E', 'F'];

  describe('given several people are off on 2027-09-15', () => {
    it.each([
      [2, 0],
      [3, 1],
      [6, 4],
    ])('when %i people are off, then two show and %i are hidden', (people, hidden) => {
      const weeks = build(
        names.slice(0, people).map((name) => createLeave(name, '2027-09-15', '2027-09-15')),
      );

      const cell = findCell(weeks, '2027-09-15');
      expect(weeks[2].bars).toHaveLength(2);
      expect(cell?.hiddenCount).toBe(hidden);
      expect(cell?.events).toHaveLength(people);
    });

    it('when one leave is longer, then it comes first', () => {
      const weeks = build([
        createLeave('An', '2027-09-15', '2027-09-15'),
        createLeave('Hà', '2027-09-13', '2027-09-17'),
      ]);

      expect(describeBars(weeks[2])).toEqual(['Hà 1-5 row 1', 'An 3-3 row 2']);
    });

    it('when a row is free after another leave, then the next leave uses it', () => {
      const weeks = build([
        createLeave('An', '2027-09-13', '2027-09-14'),
        createLeave('Bình', '2027-09-16', '2027-09-17'),
      ]);

      expect(describeBars(weeks[2])).toEqual(['An 1-2 row 1', 'Bình 4-5 row 1']);
    });
  });
});

describe('AC-8.09 birthdays are on the calendar', () => {
  describe('given Bình has a birthday on Wednesday 2027-09-15', () => {
    const birthdays = [{ date: '2027-09-15', employeeName: 'Bình' }];

    it('when An is off that day, then the birthday comes after the leave', () => {
      const weeks = build([createLeave('An', '2027-09-15', '2027-09-15')], birthdays);

      expect(describeBars(weeks[2])).toEqual(['An 3-3 row 1', 'Bình 3-3 row 2']);
      expect(weeks[2].bars[1].event.kind).toBe('BIRTHDAY');
    });
  });
});

describe('listLegendTypes', () => {
  describe('given annual leave and sick leave are in use', () => {
    const activeTypes = [
      { name: 'Phép năm', color: '#0b6bcb' },
      { name: 'Nghỉ ốm', color: '#c25700' },
    ];

    it('when the month has no leave, then both types are listed', () => {
      const types = listLegendTypes(activeTypes, {
        month: '2027-09',
        days: [],
        leaves: [],
        birthdays: [],
      });

      expect(types).toEqual(activeTypes);
    });

    it('when the month has leave of a type no longer in use, then that type is listed too', () => {
      const oldType = { name: 'Nghỉ bù', color: '#2e7d32' };

      const types = listLegendTypes(activeTypes, {
        month: '2027-09',
        days: [],
        leaves: [createLeave('An', '2027-09-15', '2027-09-15', oldType)],
        birthdays: [],
      });

      expect(types).toEqual([...activeTypes, oldType]);
    });
  });
});
