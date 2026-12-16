import type { Role } from '@api/common/auth/role';
import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

interface Day {
  date: string;
  dayType: string;
  dayName: string | null;
  shiftName: string | null;
  shiftStartTime: string | null;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
  late: boolean;
}

interface ListItem extends Day {
  fullName: string;
  departmentName: string;
}

const world = new TestWorld();
let hr: Actor;
let admin: Actor;
let an: Actor;
let anId: string;
let departmentId: string;
let officeShiftId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  departmentId = await world.addDepartment('Kỹ thuật');
  officeShiftId = await world.addShift('Ca hành chính', '08:00', '17:00');
  admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
  ({ actor: hr } = await addStaff('HR01', 'Trần Thị Chi', 'HR', officeShiftId));
  ({ actor: an, id: anId } = await addStaff('NV001', 'Nguyễn Văn An', 'EMPLOYEE', officeShiftId));
});

function at(day: string, time: string): string {
  return `${day}T${time}+07:00`;
}

async function addStaff(
  code: string,
  fullName: string,
  role: Role,
  shiftId: string | null,
  department = departmentId,
): Promise<{ actor: Actor; id: string }> {
  const email = `${code.toLowerCase()}@emmaworks.store`;
  const positionId = await world.addPosition(`P-${code}`);
  const id = await world.addEmployee(
    { code, fullName, workEmail: email },
    { departmentId: department, positionId },
  );
  if (shiftId !== null) {
    await world.prisma.shiftAssignment.create({
      data: { employeeId: id, shiftId, effectiveFrom: new Date('2027-03-01T00:00:00.000Z') },
    });
  }
  return { actor: await world.addActor(email, role, id), id };
}

async function addCalendarDay(name: string, type: 'DAY_OFF' | 'WORKING_DAY', date: string) {
  await world.prisma.workingCalendarEntry.create({
    data: {
      name,
      type,
      startDate: new Date(`${date}T00:00:00.000Z`),
      endDate: new Date(`${date}T00:00:00.000Z`),
    },
  });
}

async function checkIn(actor: Actor, moment: string, status = 200) {
  world.setNow(moment);
  return world
    .http()
    .post('/me/attendance/check-in')
    .set('Authorization', actor.token)
    .expect(status);
}

async function checkOut(actor: Actor, moment: string, status = 200) {
  world.setNow(moment);
  return world
    .http()
    .post('/me/attendance/check-out')
    .set('Authorization', actor.token)
    .expect(status);
}

function getDayList(date: string, query = '', actor = hr) {
  return world
    .http()
    .get(`/attendance-days?date=${date}${query}`)
    .set('Authorization', actor.token);
}

async function listDay(date: string, query = ''): Promise<ListItem[]> {
  return readData<ListItem[]>(await getDayList(date, query).expect(200));
}

async function getMonth(actor: Actor, month: string): Promise<Day[]> {
  const response = await world
    .http()
    .get(`/me/attendance-months/${month}`)
    .set('Authorization', actor.token)
    .expect(200);
  return readData<{ days: Day[] }>(response).days;
}

function findDay(days: readonly Day[], date: string): Day | undefined {
  return days.find((day) => day.date === date);
}

describe('AC-5.01 a make-up working day counts as a working day', () => {
  describe('given Saturday 2027-03-13 is a make-up working day', () => {
    beforeEach(async () => {
      world.setNow(at('2027-03-20', '10:00:00'));
      await addCalendarDay('Làm bù', 'WORKING_DAY', '2027-03-13');
    });

    it('when An does not check in, then he is absent', async () => {
      const [item] = await listDay('2027-03-13', '&q=NV001');

      expect(item).toMatchObject({ dayType: 'WORKING_DAY', dayName: 'Làm bù', status: 'ABSENT' });
    });
  });
});

describe('AC-5.03 a day is judged by the shift of that day', () => {
  describe('given An moved from the 08:00 shift to a 09:00 shift on 2027-03-15', () => {
    beforeEach(async () => {
      const lateShiftId = await world.addShift('Ca muộn', '09:00', '18:00');
      await world.prisma.shiftAssignment.create({
        data: {
          employeeId: anId,
          shiftId: lateShiftId,
          effectiveFrom: new Date('2027-03-15T00:00:00.000Z'),
        },
      });
      await checkIn(an, at('2027-03-12', '08:30:00'));
      await checkOut(an, at('2027-03-12', '17:00:00'));
      await checkIn(an, at('2027-03-15', '08:30:00'));
      await checkOut(an, at('2027-03-15', '18:00:00'));
    });

    it('when the 08:00 shift later changes, then each day keeps the times it had', async () => {
      await world.prisma.shift.update({ where: { id: officeShiftId }, data: { startMinute: 540 } });

      world.setNow(at('2027-03-16', '10:00:00'));
      const days = await getMonth(an, '2027-03');
      expect(findDay(days, '2027-03-12')).toMatchObject({ shiftStartTime: '08:00', late: true });
      expect(findDay(days, '2027-03-15')).toMatchObject({ shiftStartTime: '09:00', late: false });
    });
  });
});

describe('AC-5.04 the first check-in and the last check-out of the day count', () => {
  describe('given An checked in at 07:55 on 2027-03-10', () => {
    beforeEach(async () => {
      await checkIn(an, at('2027-03-10', '07:55:00'));
    });

    it('when An checks in again at 08:30, then it is refused', async () => {
      const response = await checkIn(an, at('2027-03-10', '08:30:00'), 422);

      expect(readError(response).code).toBe('ATTENDANCE_ALREADY_CHECKED_IN');
    });

    it('when An checks out at 17:05 and again at 17:20, then the first check-in and the last check-out count', async () => {
      await checkOut(an, at('2027-03-10', '17:05:00'));

      const response = await checkOut(an, at('2027-03-10', '17:20:00'));

      expect(readData<Day>(response)).toMatchObject({
        date: '2027-03-10',
        checkInAt: '2027-03-10T00:55:00.000Z',
        checkOutAt: '2027-03-10T10:20:00.000Z',
        status: 'PRESENT',
        late: false,
      });
    });
  });

  describe('given nobody has checked in on 2027-03-10', () => {
    it('when an HR user checks in, then they are working', async () => {
      const response = await checkIn(hr, at('2027-03-10', '07:59:00'));

      expect(readData<Day>(response).status).toBe('WORKING');
    });

    it('when An checks out before checking in, then it is refused', async () => {
      const response = await checkOut(an, at('2027-03-10', '17:00:00'), 422);

      expect(readError(response).code).toBe('ATTENDANCE_NOT_CHECKED_IN');
    });

    it('when Admin, who has no employee record, checks in, then it is forbidden', async () => {
      await checkIn(admin, at('2027-03-10', '08:00:00'), 403);
    });
  });

  describe('given Bình has no shift', () => {
    let binh: Actor;

    beforeEach(async () => {
      ({ actor: binh } = await addStaff('NV002', 'Lê Văn Bình', 'EMPLOYEE', null));
    });

    it('when he checks in, then it is refused', async () => {
      const response = await checkIn(binh, at('2027-03-10', '08:00:00'), 422);

      expect(readError(response).code).toBe('ATTENDANCE_NO_SHIFT');
    });
  });

  describe('given An checked in at 23:59:59 on 2027-12-31 and at 00:00 on 2028-01-01', () => {
    beforeEach(async () => {
      await checkIn(an, at('2027-12-31', '23:59:59'));
      await checkIn(an, at('2028-01-01', '00:00:00'));
      world.setNow(at('2028-01-01', '10:00:00'));
    });

    it('when An views December, then 31 December has the first check-in', async () => {
      const december = await getMonth(an, '2027-12');

      expect(december.at(-1)).toMatchObject({
        date: '2027-12-31',
        status: 'INCOMPLETE',
        checkInAt: '2027-12-31T16:59:59.000Z',
      });
    });

    it('when An views January, then 1 January has the second check-in', async () => {
      const january = await getMonth(an, '2028-01');

      expect(january.map(({ date, checkInAt }) => [date, checkInAt])).toEqual([
        ['2028-01-01', '2027-12-31T17:00:00.000Z'],
      ]);
    });
  });
});

describe('AC-5.05 a check-in after the shift start minute is late', () => {
  describe('given An has the 08:00 shift', () => {
    it.each([
      ['08:00:00', false],
      ['08:00:59', false],
      ['08:01:00', true],
    ])('when An checks in at %s on an 08:00 shift, then late is %s', async (time, late) => {
      const response = await checkIn(an, at('2027-03-10', time));

      expect(readData<Day>(response).late).toBe(late);
    });
  });
});

describe('AC-5.06 a working day with no check-out is incomplete once the day is over', () => {
  describe('given An checked in at 08:00 on 2027-03-10 and did not check out', () => {
    beforeEach(async () => {
      await checkIn(an, at('2027-03-10', '08:00:00'));
    });

    it.each([
      ['23:59 the same day', at('2027-03-10', '23:59:00'), 'WORKING'],
      ['00:01 the next day', at('2027-03-11', '00:01:00'), 'INCOMPLETE'],
    ])('when HR views the day at %s, then he is %s', async (_moment, now, status) => {
      world.setNow(now);

      const items = await listDay('2027-03-10');

      expect(items.find(({ fullName }) => fullName === 'Nguyễn Văn An')?.status).toBe(status);
    });
  });
});

describe('AC-5.07 a working day with no check-in is absent; other days are not', () => {
  describe('given 2027-03-08 is a day off and today is 2027-03-20', () => {
    beforeEach(async () => {
      world.setNow(at('2027-03-20', '10:00:00'));
      await addCalendarDay('Nghỉ bù', 'DAY_OFF', '2027-03-08');
    });

    it.each([
      ['Tuesday 2027-03-09', 'absent', '2027-03-09', { status: 'ABSENT', dayType: 'WORKING_DAY' }],
      ['Saturday 2027-03-13', 'off', '2027-03-13', { status: 'OFF', dayType: 'REST_DAY' }],
      [
        'the day off 2027-03-08',
        'off',
        '2027-03-08',
        { status: 'OFF', dayType: 'DAY_OFF', dayName: 'Nghỉ bù' },
      ],
    ])(
      'when An views %s without a check-in, then it is %s',
      async (_day, _result, date, expected) => {
        const days = await getMonth(an, '2027-03');

        expect(findDay(days, date)).toMatchObject(expected);
      },
    );
  });

  describe('given 2027-03-13 is a Saturday', () => {
    it('when An checks in on a Saturday, then the check-in is kept and is not late', async () => {
      const response = await checkIn(an, at('2027-03-13', '10:00:00'));

      expect(readData<Day>(response)).toMatchObject({
        dayType: 'REST_DAY',
        status: 'WORKING',
        late: false,
      });
    });
  });

  describe('given An was absent on 2027-03-02', () => {
    beforeEach(() => {
      world.setNow(at('2027-03-20', '10:00:00'));
    });

    it('when a day off is entered for that day later, then he is no longer absent', async () => {
      await addCalendarDay('Nghỉ bù', 'DAY_OFF', '2027-03-02');

      expect((await listDay('2027-03-02', '&q=NV001'))[0].status).toBe('OFF');
    });
  });
});

describe('AC-5.08 HR sees the daily list of one date', () => {
  describe('given on 2027-03-10 An was on time, Bình late, and Dung of Sales and Chi of HR absent', () => {
    beforeEach(async () => {
      const salesId = await world.addDepartment('Kinh doanh');
      const { actor: binh } = await addStaff('NV002', 'Lê Văn Bình', 'EMPLOYEE', officeShiftId);
      await addStaff('NV003', 'Phạm Thị Dung', 'EMPLOYEE', officeShiftId, salesId);
      await checkIn(an, at('2027-03-10', '07:55:00'));
      await checkOut(an, at('2027-03-10', '17:20:00'));
      await checkIn(binh, at('2027-03-10', '08:12:00'));
      await checkOut(binh, at('2027-03-10', '17:00:00'));
      world.setNow(at('2027-03-11', '09:00:00'));
    });

    it('when HR views the day, then every employee is listed with their status', async () => {
      const items = await listDay('2027-03-10');

      expect(items.map(({ fullName, status, late }) => [fullName, status, late])).toEqual([
        ['Lê Văn Bình', 'PRESENT', true],
        ['Nguyễn Văn An', 'PRESENT', false],
        ['Phạm Thị Dung', 'ABSENT', false],
        ['Trần Thị Chi', 'ABSENT', false],
      ]);
    });

    it('when HR filters by Engineering, then only its employees are listed', async () => {
      const items = await listDay('2027-03-10', `&departmentId=${departmentId}`);

      expect(items.map(({ fullName }) => fullName)).toEqual([
        'Lê Văn Bình',
        'Nguyễn Văn An',
        'Trần Thị Chi',
      ]);
    });

    it('when HR views the day, then each row shows the department and the shift', async () => {
      const items = await listDay('2027-03-10');

      expect(items.find(({ fullName }) => fullName === 'Nguyễn Văn An')).toMatchObject({
        departmentName: 'Kỹ thuật',
        shiftName: 'Ca hành chính',
        shiftStartTime: '08:00',
      });
    });

    it('when HR filters by absent, then only Dung and Chi are listed', async () => {
      const response = await getDayList('2027-03-10', '&status=ABSENT').expect(200);

      expect(readData<ListItem[]>(response).map(({ fullName }) => fullName)).toEqual([
        'Phạm Thị Dung',
        'Trần Thị Chi',
      ]);
      expect(readMeta(response).pagination?.total).toBe(2);
    });
  });

  describe('given today is 2027-03-10', () => {
    beforeEach(() => {
      world.setNow(at('2027-03-10', '09:00:00'));
    });

    it('when HR views a day before anyone started, then the list is empty', async () => {
      const items = await listDay('2027-02-26');

      expect(items).toEqual([]);
    });

    it('when HR views tomorrow, then it is refused', async () => {
      const response = await getDayList('2027-03-11').expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_DATE_IN_FUTURE');
    });

    it.each([
      ['an employee', () => an],
      ['Admin', () => admin],
    ])('when %s views the daily list, then it is forbidden', async (_who, actor) => {
      await getDayList('2027-03-10', '', actor()).expect(403);
    });
  });
});

describe('AC-5.09 the employee sees their own days', () => {
  describe('given An was present on 2027-03-10 and today is 2027-03-11', () => {
    beforeEach(async () => {
      await checkIn(an, at('2027-03-10', '07:58:00'));
      await checkOut(an, at('2027-03-10', '17:01:00'));
      world.setNow(at('2027-03-11', '08:30:00'));
    });

    it('when An views March, then it lists every day from 1 March to today', async () => {
      const days = await getMonth(an, '2027-03');

      expect(days.map(({ date }) => date)).toEqual(
        Array.from(
          { length: 11 },
          (_unused, index) => `2027-03-${String(index + 1).padStart(2, '0')}`,
        ),
      );
    });

    it('when An views March, then each day shows its status', async () => {
      const days = await getMonth(an, '2027-03');

      expect(findDay(days, '2027-03-09')?.status).toBe('ABSENT');
      expect(findDay(days, '2027-03-10')).toMatchObject({ status: 'PRESENT', late: false });
      expect(findDay(days, '2027-03-11')?.status).toBe('NOT_CHECKED_IN');
    });

    it('when An views February, before his start date, then it is empty', async () => {
      const days = await getMonth(an, '2027-02');

      expect(days).toEqual([]);
    });
  });

  describe('given it is 07:30 on 2027-03-10 and An has not checked in', () => {
    beforeEach(() => {
      world.setNow(at('2027-03-10', '07:30:00'));
    });

    it('when An views today, then he sees his shift and that he has not checked in', async () => {
      const response = await world
        .http()
        .get('/me/attendance/today')
        .set('Authorization', an.token)
        .expect(200);

      expect(readData<Day>(response)).toMatchObject({
        date: '2027-03-10',
        shiftName: 'Ca hành chính',
        shiftStartTime: '08:00',
        status: 'NOT_CHECKED_IN',
      });
    });
  });
});
