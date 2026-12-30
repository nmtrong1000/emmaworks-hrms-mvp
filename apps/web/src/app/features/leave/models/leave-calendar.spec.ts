import {
  type CalendarEvent,
  type CalendarLeave,
  type CalendarMonth,
  type CalendarWeek,
  buildWeeks,
  filterByTags,
  filterByUnit,
  findLeaveProgress,
  findRequestObstacle,
  getWeekday,
  listEvents,
  listTags,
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
  unit: Partial<Pick<CalendarLeave, 'departmentId' | 'positionId'>> = {},
): CalendarLeave {
  return {
    leaveRequestId: `${employeeName} ${startDate}`,
    employeeName,
    startDate,
    endDate,
    leaveType,
    departmentId: null,
    positionId: null,
    ...unit,
  };
}

function createMonth(
  leaves: readonly CalendarLeave[],
  birthdays: CalendarMonth['birthdays'] = [],
): CalendarMonth {
  return {
    month: '2027-09',
    days: listSeptemberDays(),
    leaves: [...leaves],
    birthdays,
  };
}

function build(
  leaves: readonly CalendarLeave[],
  birthdays: CalendarMonth['birthdays'] = [],
): readonly CalendarWeek[] {
  const month = createMonth(leaves, birthdays);
  return buildWeeks(month, listEvents(month), []);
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
    const birthdays = [
      { date: '2027-09-15', employeeName: 'Bình', departmentId: null, positionId: null },
    ];

    it('when An is off that day, then the birthday comes after the leave', () => {
      const weeks = build([createLeave('An', '2027-09-15', '2027-09-15')], birthdays);

      expect(describeBars(weeks[2])).toEqual(['An 3-3 row 1', 'Bình 3-3 row 2']);
      expect(weeks[2].bars[1].event.kind).toBe('BIRTHDAY');
    });
  });
});

describe('a holiday marks its days', () => {
  it.each([
    ['2027-09-02', 'Quốc khánh'],
    ['2027-09-11', 'Làm bù Quốc khánh'],
    ['2027-09-15', undefined],
  ])('when the weeks are built, then %s is named %s', (date, name) => {
    expect(findCell(build([]), date)?.namedDay?.name).toBe(name);
  });
});

describe('the filters of the calendar', () => {
  const annual = { name: 'Phép năm', color: '#0b6bcb' };
  const sick = { name: 'Nghỉ ốm', color: '#c25700' };

  describe('given two people on annual leave, one on sick leave and one birthday', () => {
    const events = listEvents(
      createMonth(
        [
          createLeave('An', '2027-09-15', '2027-09-15', sick, { departmentId: 'sales' }),
          createLeave('Bình', '2027-09-15', '2027-09-15', annual, { departmentId: 'tech' }),
          createLeave('Chi', '2027-09-16', '2027-09-16', annual, {
            departmentId: 'tech',
            positionId: 'lead',
          }),
          createLeave('Dũng', '2027-09-18', '2027-09-19', annual),
        ],
        [
          {
            date: '2027-09-15',
            employeeName: 'Hà',
            departmentId: 'sales',
            positionId: 'lead',
          },
        ],
      ),
    );
    const listNames = (shown: readonly CalendarEvent[]) => shown.map(({ name }) => name);

    it('when the tags are listed, then the most used type is first and birthdays last', () => {
      const tags = listTags(events, []);

      expect(tags.map(({ kind, leaveTypeName, count }) => [leaveTypeName ?? kind, count])).toEqual([
        ['Phép năm', 2],
        ['Nghỉ ốm', 1],
        ['BIRTHDAY', 1],
      ]);
    });

    it('when a picked tag has no event left, then it stays with 0', () => {
      const picked = listTags(events, []).slice(0, 1);

      expect(listTags([], picked)).toEqual([{ ...picked[0], count: 0 }]);
    });

    it('when no tag is picked, then every event shows', () => {
      expect(filterByTags(events, [])).toEqual(events);
    });

    it('when sick leave is picked, then only it and the holidays show', () => {
      const picked = listTags(events, []).filter(
        ({ leaveTypeName }) => leaveTypeName === 'Nghỉ ốm',
      );

      expect(listNames(filterByTags(events, picked))).toEqual([
        'Quốc khánh',
        'Làm bù Quốc khánh',
        'An',
      ]);
    });

    it.each([
      [['tech'], [], ['Bình', 'Chi']],
      [[], ['lead'], ['Chi', 'Hà']],
      [['tech'], ['lead'], ['Chi']],
      [['tech', 'sales'], [], ['An', 'Bình', 'Chi', 'Hà']],
    ])(
      'when the departments are %j and the positions %j, then %j and the holidays show',
      (departments, positions, names) => {
        expect(listNames(filterByUnit(events, departments, positions))).toEqual([
          'Quốc khánh',
          'Làm bù Quốc khánh',
          ...names,
        ]);
      },
    );
  });
});

describe('findRequestObstacle', () => {
  it.each([
    ['2027-09-08', '2027-09-07', 'yesterday', null],
    ['2027-09-08', '2027-09-09', 'a working day to come', null],
    ['2027-09-08', '2027-09-11', 'a make-up day', null],
    ['2027-09-08', '2027-09-12', 'a Sunday', 'notWorkingDay'],
    ['2027-09-08', '2027-09-02', 'a holiday', 'notWorkingDay'],
    ['2027-10-31', '2027-09-01', 'a day of last month', null],
    ['2027-11-01', '2027-09-30', 'a day before last month', 'tooLate'],
  ])('when today is %s, then %s (%s) gives %s', (today, date, _what, expected) => {
    const cell = findCell(build([]), date);
    if (cell === undefined) throw new Error(`No day ${date}`);

    expect(findRequestObstacle(cell, today)).toBe(expected);
  });

  const MORNING_8 = ['2027-09-08', 'MORNING', '2027-09-08', 'MORNING'] as const;
  const AFTERNOON_8 = ['2027-09-08', 'AFTERNOON', '2027-09-08', 'AFTERNOON'] as const;
  const FROM_AFTERNOON_8_TO_10 = ['2027-09-08', 'AFTERNOON', '2027-09-10', 'AFTERNOON'] as const;

  it.each([
    ['the whole day', '2027-09-08', [['2027-09-08', 'MORNING', '2027-09-08', 'AFTERNOON']], true],
    ['its morning', '2027-09-08', [MORNING_8], false],
    ['its afternoon', '2027-09-08', [AFTERNOON_8], false],
    ['both halves apart', '2027-09-08', [MORNING_8, AFTERNOON_8], true],
    ['the afternoon to the 10th', '2027-09-08', [FROM_AFTERNOON_8_TO_10], false],
    ['days around it', '2027-09-09', [FROM_AFTERNOON_8_TO_10], true],
    ['another day', '2027-09-13', [FROM_AFTERNOON_8_TO_10], false],
  ] as const)(
    'when the user asked for %s, then %s is requested: %s',
    (_what, date, own, isTaken) => {
      const month = createMonth([]);
      const ownLeave = own.map(([startDate, startHalf, endDate, endHalf]) => ({
        startDate,
        startHalf,
        endDate,
        endHalf,
      }));
      const cell = findCell(buildWeeks(month, [], ownLeave), date);
      if (cell === undefined) throw new Error(`No day ${date}`);

      expect(findRequestObstacle(cell, '2027-09-08')).toBe(isTaken ? 'alreadyRequested' : null);
    },
  );
});

describe('findLeaveProgress', () => {
  it.each([
    ['2027-09-08', '2027-09-10', '2027-09-09', { position: 2, total: 3 }],
    ['2027-09-10', '2027-09-14', '2027-09-13', { position: 3, total: 4 }],
    ['2027-09-08', '2027-09-08', '2027-09-08', null],
    ['2027-08-26', '2027-08-31', '2027-08-31', null],
    ['2027-09-30', '2027-10-05', '2027-09-30', null],
  ])('when a leave runs from %s to %s, then %s gives %j', (startDate, endDate, date, expected) => {
    const [event] = listEvents(createMonth([createLeave('Chi', startDate, endDate)])).filter(
      ({ kind }) => kind === 'LEAVE',
    );

    expect(findLeaveProgress(event, date, '2027-08-30', '2027-10-03')).toEqual(expected);
  });
});

describe('getWeekday', () => {
  it.each([
    ['2027-09-06', 'MON'],
    ['2027-09-12', 'SUN'],
  ])('when the date is %s, then it is %s', (date, expected) => {
    expect(getWeekday(date)).toBe(expected);
  });
});
