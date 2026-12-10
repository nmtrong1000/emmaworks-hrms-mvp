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

/** A moment in Asia/Ho_Chi_Minh. */
function at(day: string, time: string): string {
  return `${day}T${time}+07:00`;
}

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('daily attendance', () => {
  const world = new TestWorld();
  let hr: Actor;
  let admin: Actor;
  let an: Actor;
  let anId: string;
  let departmentId: string;
  let officeShiftId: string;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  /** An employee with an account, on a shift from 2027-03-01. */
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

  async function listDay(date: string, query = ''): Promise<ListItem[]> {
    const response = await world
      .http()
      .get(`/attendance-days?date=${date}${query}`)
      .set('Authorization', hr.token)
      .expect(200);
    return readData<ListItem[]>(response);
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

  beforeEach(async () => {
    await world.reset();
    departmentId = await world.addDepartment('Kỹ thuật');
    officeShiftId = await world.addShift('Ca hành chính', '08:00', '17:00');
    admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
    ({ actor: hr } = await addStaff('HR01', 'Trần Thị Chi', 'HR', officeShiftId));
    ({ actor: an, id: anId } = await addStaff('NV001', 'Nguyễn Văn An', 'EMPLOYEE', officeShiftId));
  });

  it('AC-5.04 the first check-in and the last check-out of the day count', async () => {
    await checkIn(an, at('2027-03-10', '07:55:00'));
    const again = await checkIn(an, at('2027-03-10', '08:30:00'), 422);
    await checkOut(an, at('2027-03-10', '17:05:00'));
    const last = await checkOut(an, at('2027-03-10', '17:20:00'));

    expect(readError(again).code).toBe('ATTENDANCE_ALREADY_CHECKED_IN');
    expect(readData<Day>(last)).toMatchObject({
      date: '2027-03-10',
      checkInAt: '2027-03-10T00:55:00.000Z',
      checkOutAt: '2027-03-10T10:20:00.000Z',
      status: 'PRESENT',
      late: false,
    });
  });

  it('AC-5.04 an HR user checks in too', async () => {
    const response = await checkIn(hr, at('2027-03-10', '07:59:00'));

    expect(readData<Day>(response).status).toBe('WORKING');
  });

  it('AC-5.04 refuses a check-out before any check-in, and a check-in without a shift', async () => {
    const { actor: binh } = await addStaff('NV002', 'Lê Văn Bình', 'EMPLOYEE', null);

    const noCheckIn = await checkOut(an, at('2027-03-10', '17:00:00'), 422);
    const noShift = await checkIn(binh, at('2027-03-10', '08:00:00'), 422);

    expect(readError(noCheckIn).code).toBe('ATTENDANCE_NOT_CHECKED_IN');
    expect(readError(noShift).code).toBe('ATTENDANCE_NO_SHIFT');
  });

  it('AC-5.04 Admin, who has no employee record, cannot check in', async () => {
    world.setNow(at('2027-03-10', '08:00:00'));
    await world
      .http()
      .post('/me/attendance/check-in')
      .set('Authorization', admin.token)
      .expect(403);
  });

  it.each([
    ['08:00:00', false],
    ['08:00:59', false],
    ['08:01:00', true],
  ])('AC-5.05 a check-in at %s on an 08:00 shift is late: %s', async (time, late) => {
    const response = await checkIn(an, at('2027-03-10', time));

    expect(readData<Day>(response).late).toBe(late);
  });

  it('AC-5.03 a day is judged by the shift of that day, and keeps the times it had', async () => {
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
    await world.prisma.shift.update({ where: { id: officeShiftId }, data: { startMinute: 540 } });
    world.setNow(at('2027-03-16', '10:00:00'));

    const days = await getMonth(an, '2027-03');
    expect(findDay(days, '2027-03-12')).toMatchObject({ shiftStartTime: '08:00', late: true });
    expect(findDay(days, '2027-03-15')).toMatchObject({ shiftStartTime: '09:00', late: false });
  });

  it('AC-5.06 a working day with no check-out is incomplete once the day is over', async () => {
    await checkIn(an, at('2027-03-10', '08:00:00'));

    world.setNow(at('2027-03-10', '23:59:00'));
    const sameDay = await listDay('2027-03-10');
    world.setNow(at('2027-03-11', '00:01:00'));
    const nextDay = await listDay('2027-03-10');

    expect(sameDay.find(({ fullName }) => fullName === 'Nguyễn Văn An')?.status).toBe('WORKING');
    expect(nextDay.find(({ fullName }) => fullName === 'Nguyễn Văn An')?.status).toBe('INCOMPLETE');
  });

  it('AC-5.04 a check-in at midnight on New Year belongs to the day in Vietnam', async () => {
    await checkIn(an, at('2027-12-31', '23:59:59'));
    await checkIn(an, at('2028-01-01', '00:00:00'));

    world.setNow(at('2028-01-01', '10:00:00'));
    const december = await getMonth(an, '2027-12');
    const january = await getMonth(an, '2028-01');

    expect(december.at(-1)).toMatchObject({ date: '2027-12-31', status: 'INCOMPLETE' });
    expect(findDay(december, '2027-12-31')?.checkInAt).toBe('2027-12-31T16:59:59.000Z');
    expect(january.map(({ date }) => date)).toEqual(['2028-01-01']);
    expect(january[0]?.checkInAt).toBe('2027-12-31T17:00:00.000Z');
  });

  it('AC-5.07 a working day with no check-in is absent; a weekend or day off is not', async () => {
    world.setNow(at('2027-03-20', '10:00:00'));
    await world.prisma.workingCalendarEntry.create({
      data: {
        name: 'Nghỉ bù',
        type: 'DAY_OFF',
        startDate: new Date('2027-03-08T00:00:00.000Z'),
        endDate: new Date('2027-03-08T00:00:00.000Z'),
      },
    });

    const days = await getMonth(an, '2027-03');

    expect(findDay(days, '2027-03-09')).toMatchObject({ status: 'ABSENT', dayType: 'WORKING_DAY' });
    expect(findDay(days, '2027-03-13')).toMatchObject({ status: 'OFF', dayType: 'REST_DAY' });
    expect(findDay(days, '2027-03-08')).toMatchObject({
      status: 'OFF',
      dayType: 'DAY_OFF',
      dayName: 'Nghỉ bù',
    });
  });

  it('AC-5.01 a make-up working day with no check-in is absent', async () => {
    world.setNow(at('2027-03-20', '10:00:00'));
    await world.prisma.workingCalendarEntry.create({
      data: {
        name: 'Làm bù',
        type: 'WORKING_DAY',
        startDate: new Date('2027-03-13T00:00:00.000Z'),
        endDate: new Date('2027-03-13T00:00:00.000Z'),
      },
    });

    const [item] = await listDay('2027-03-13', '&q=NV001');

    expect(item).toMatchObject({ dayType: 'WORKING_DAY', dayName: 'Làm bù', status: 'ABSENT' });
  });

  it('AC-5.07 a check-in on a rest day is kept but is never late', async () => {
    const response = await checkIn(an, at('2027-03-13', '10:00:00'));

    expect(readData<Day>(response)).toMatchObject({
      dayType: 'REST_DAY',
      status: 'WORKING',
      late: false,
    });
  });

  it('AC-5.07 a day off entered later counts again: the day is no longer absent', async () => {
    world.setNow(at('2027-03-20', '10:00:00'));
    expect((await listDay('2027-03-02', '&q=NV001'))[0].status).toBe('ABSENT');

    await world.prisma.workingCalendarEntry.create({
      data: {
        name: 'Nghỉ bù',
        type: 'DAY_OFF',
        startDate: new Date('2027-03-02T00:00:00.000Z'),
        endDate: new Date('2027-03-02T00:00:00.000Z'),
      },
    });

    expect((await listDay('2027-03-02', '&q=NV001'))[0].status).toBe('OFF');
  });

  it('AC-5.08 HR sees the daily list of one date, for all employees or one department', async () => {
    const salesId = await world.addDepartment('Kinh doanh');
    const { actor: binh } = await addStaff('NV002', 'Lê Văn Bình', 'EMPLOYEE', officeShiftId);
    await addStaff('NV003', 'Phạm Thị Dung', 'EMPLOYEE', officeShiftId, salesId);
    await checkIn(an, at('2027-03-10', '07:55:00'));
    await checkOut(an, at('2027-03-10', '17:20:00'));
    await checkIn(binh, at('2027-03-10', '08:12:00'));
    await checkOut(binh, at('2027-03-10', '17:00:00'));
    world.setNow(at('2027-03-11', '09:00:00'));

    const all = await listDay('2027-03-10');
    const engineering = await listDay('2027-03-10', `&departmentId=${departmentId}`);
    const absent = await world
      .http()
      .get('/attendance-days?date=2027-03-10&status=ABSENT')
      .set('Authorization', hr.token)
      .expect(200);

    expect(all.map(({ fullName, status, late }) => [fullName, status, late])).toEqual([
      ['Lê Văn Bình', 'PRESENT', true],
      ['Nguyễn Văn An', 'PRESENT', false],
      ['Phạm Thị Dung', 'ABSENT', false],
      ['Trần Thị Chi', 'ABSENT', false],
    ]);
    expect(engineering.map(({ fullName }) => fullName)).toEqual([
      'Lê Văn Bình',
      'Nguyễn Văn An',
      'Trần Thị Chi',
    ]);
    expect(engineering[1]).toMatchObject({
      departmentName: 'Kỹ thuật',
      shiftName: 'Ca hành chính',
      shiftStartTime: '08:00',
    });
    expect(readData<ListItem[]>(absent).map(({ fullName }) => fullName)).toEqual([
      'Phạm Thị Dung',
      'Trần Thị Chi',
    ]);
    expect(readMeta(absent).pagination?.total).toBe(2);
  });

  it('AC-5.08 the daily list leaves out employees before their start date and refuses a future date', async () => {
    world.setNow(at('2027-03-10', '09:00:00'));

    const beforeStart = await listDay('2027-02-26');
    const future = await world
      .http()
      .get('/attendance-days?date=2027-03-11')
      .set('Authorization', hr.token)
      .expect(422);

    expect(beforeStart).toEqual([]);
    expect(readError(future).code).toBe('ATTENDANCE_DATE_IN_FUTURE');
  });

  it('AC-5.08 only HR sees the daily list', async () => {
    world.setNow(at('2027-03-10', '09:00:00'));
    await world
      .http()
      .get('/attendance-days?date=2027-03-10')
      .set('Authorization', an.token)
      .expect(403);
    await world
      .http()
      .get('/attendance-days?date=2027-03-10')
      .set('Authorization', admin.token)
      .expect(403);
  });

  it('AC-5.09 the employee sees their own days of a month, from the start date to today', async () => {
    await checkIn(an, at('2027-03-10', '07:58:00'));
    await checkOut(an, at('2027-03-10', '17:01:00'));
    world.setNow(at('2027-03-11', '08:30:00'));

    const days = await getMonth(an, '2027-03');

    expect(days.map(({ date }) => date)).toEqual(
      Array.from(
        { length: 11 },
        (_unused, index) => `2027-03-${String(index + 1).padStart(2, '0')}`,
      ),
    );
    expect(findDay(days, '2027-03-09')?.status).toBe('ABSENT');
    expect(findDay(days, '2027-03-10')).toMatchObject({ status: 'PRESENT', late: false });
    expect(findDay(days, '2027-03-11')?.status).toBe('NOT_CHECKED_IN');
    expect(await getMonth(an, '2027-02')).toEqual([]);
  });

  it('AC-5.09 today shows the shift and the status before check-in', async () => {
    world.setNow(at('2027-03-10', '07:30:00'));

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
