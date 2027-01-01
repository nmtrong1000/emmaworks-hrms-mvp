import { randomUUID } from 'node:crypto';
import type { Role } from '@api/common/auth/role';
import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

interface Timesheet {
  month: string;
  from: string;
  to: string;
  countedTo: string | null;
  provisional: boolean;
  monthWorkingDays: number;
  fullName: string;
  departmentName: string;
  workingDays: number;
  publicHolidays: number;
  workedDays: string;
  absentDays: string;
  incompleteDays: string;
  lateArrivals: number;
  paidLeaveDays: string;
  unpaidLeaveDays: string;
  leaveDays: { leaveTypeName: string; paid: boolean; days: string }[];
  weekdayOvertimeHours: string;
  restDayOvertimeHours: string;
  publicHolidayOvertimeHours: string;
  checkedInOnLeaveDates: string[];
}

interface TimesheetMonth {
  from: string;
  to: string;
  monthWorkingDays: number;
  pendingCorrections: number;
  pendingOvertime: number;
  pendingLeave: number;
  missingCheckOuts: { employeeId: string; fullName: string; date: string }[];
  canExport: boolean;
}

interface EmployeeTimesheet {
  timesheet: Timesheet;
  canCorrect: boolean;
  days: {
    date: string;
    status: string;
    late: boolean;
    checkInAt: string | null;
    leaves: { leaveTypeName: string; paid: boolean; part: string }[];
    overtimeMinutes: number;
  }[];
}

interface Leave {
  readonly type?: 'ANNUAL' | 'SICK' | 'UNPAID';
  readonly status?: 'PENDING' | 'APPROVED';
  readonly startHalf?: 'MORNING' | 'AFTERNOON';
  readonly endHalf?: 'MORNING' | 'AFTERNOON';
}

const MARCH_WORKING_DATES = [
  ...['01', '02', '03', '04', '05', '08', '09', '10', '11', '12', '15', '16'],
  ...['17', '18', '19', '22', '23', '24', '25', '26', '29', '30', '31'],
].map((day) => `2027-03-${day}`);

const world = new TestWorld();
let hr: Actor;
let hrId: string;
let an: Actor;
let anId: string;
let binhId: string;
let engineeringId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-04-01T09:00:00+07:00');
  engineeringId = await world.addDepartment('Kỹ thuật');
  const salesId = await world.addDepartment('Kinh doanh');
  const shiftId = await world.addShift();
  ({ actor: hr, id: hrId } = await addStaff('HR01', 'Trần Thị Mai', 'HR', salesId, shiftId));
  ({ actor: an, id: anId } = await addStaff(
    'NV001',
    'Nguyễn Văn An',
    'EMPLOYEE',
    engineeringId,
    shiftId,
  ));
  ({ id: binhId } = await addStaff('NV002', 'Phạm Văn Bình', 'EMPLOYEE', salesId, shiftId));
});

function toDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

function toMoment(day: string, time: string): Date {
  return new Date(`${day}T${time}:00+07:00`);
}

async function addStaff(
  code: string,
  fullName: string,
  role: Role,
  departmentId: string,
  shiftId: string,
): Promise<{ actor: Actor; id: string }> {
  const workEmail = `${code.toLowerCase()}@emmaworks.store`;
  const positionId = await world.addPosition(`P-${code}`);
  const id = await world.addEmployee({ code, fullName, workEmail }, { departmentId, positionId });
  await world.prisma.shiftAssignment.create({
    data: { employeeId: id, shiftId, effectiveFrom: toDate('2027-03-01') },
  });
  return { actor: await world.addActor(workEmail, role, id), id };
}

async function addAttendance(
  employeeId: string,
  dates: readonly string[],
  checkIn = '07:55',
  checkOut: string | null = '17:20',
): Promise<void> {
  await world.prisma.attendanceRecord.createMany({
    data: dates.map((date) => ({
      employeeId,
      workDate: toDate(date),
      checkInAt: toMoment(date, checkIn),
      checkOutAt: checkOut === null ? null : toMoment(date, checkOut),
      shiftStartMinute: 480,
      shiftEndMinute: 1020,
    })),
  });
}

async function addLeave(
  employeeId: string,
  from: string,
  to: string,
  leave: Leave = {},
): Promise<string> {
  const request = await world.prisma.leaveRequest.create({
    data: {
      employee: { connect: { id: employeeId } },
      leaveType: { connect: { code: leave.type ?? 'ANNUAL' } },
      startDate: toDate(from),
      startHalf: leave.startHalf ?? 'MORNING',
      endDate: toDate(to),
      endHalf: leave.endHalf ?? 'AFTERNOON',
      reason: 'Việc gia đình',
      status: leave.status ?? 'APPROVED',
    },
  });
  return request.id;
}

async function addOvertime(
  date: string,
  from: string,
  to: string,
  status: 'PENDING' | 'APPROVED' = 'APPROVED',
): Promise<void> {
  await world.prisma.overtimeRequest.create({
    data: {
      employeeId: anId,
      workDate: toDate(date),
      startAt: toMoment(date, from),
      endAt: toMoment(date, to),
      reason: 'Kịp tiến độ',
      status,
    },
  });
}

async function addPendingCorrection(date: string): Promise<void> {
  await world.prisma.correctionRequest.create({
    data: {
      employeeId: anId,
      workDate: toDate(date),
      proposedCheckInAt: toMoment(date, '08:00'),
      reason: 'Quên chấm công',
    },
  });
}

async function addHoliday(name: string, from: string, to = from): Promise<void> {
  await world.prisma.workingCalendarEntry.create({
    data: { name, type: 'DAY_OFF', startDate: toDate(from), endDate: toDate(to) },
  });
}

function get(actor: Actor, path: string) {
  return world.http().get(path).set('Authorization', actor.token);
}

async function listTimesheets(query: string): Promise<Timesheet[]> {
  return readData<Timesheet[]>(await get(hr, `/attendance/timesheets?${query}`).expect(200));
}

async function getOf(code: string, month = '2027-03'): Promise<Timesheet | undefined> {
  return (await listTimesheets(`month=${month}&q=${code}`)).at(0);
}

async function getMonth(month = '2027-03'): Promise<TimesheetMonth> {
  return readData<TimesheetMonth>(
    await get(hr, `/attendance/timesheet-months/${month}`).expect(200),
  );
}

async function getDays(employeeId: string): Promise<EmployeeTimesheet> {
  const response = await get(hr, `/attendance/timesheets/${employeeId}/2027-03`).expect(200);
  return readData<EmployeeTimesheet>(response);
}

describe('AC-10.01 HR sees the totals of each employee for a month', () => {
  describe('given An worked 20 days (2 late), had 1 day of leave, 1 absence and 1 day without a check-out', () => {
    beforeEach(async () => {
      const notWorked = ['2027-03-02', '2027-03-03', '2027-03-09', '2027-03-11', '2027-03-12'];
      const onTime = MARCH_WORKING_DATES.filter((date) => !notWorked.includes(date));
      await addAttendance(anId, onTime);
      await addAttendance(anId, ['2027-03-02', '2027-03-03'], '08:01');
      await addAttendance(anId, ['2027-03-11'], '07:55', null);
      await addLeave(anId, '2027-03-12', '2027-03-12');
    });

    it('when HR opens March 2027, then each total is right', async () => {
      const timesheet = await getOf('NV001');

      expect(timesheet).toMatchObject({
        month: '2027-03',
        countedTo: '2027-03-31',
        provisional: false,
        fullName: 'Nguyễn Văn An',
        departmentName: 'Kỹ thuật',
        monthWorkingDays: 23,
        workingDays: 23,
        workedDays: '20',
        lateArrivals: 2,
        absentDays: '1',
        incompleteDays: '1',
        paidLeaveDays: '1',
      });
    });
  });

  describe('given three employees in two departments', () => {
    it('when HR filters by Kỹ thuật, then only An is listed', async () => {
      const timesheets = await listTimesheets(`month=2027-03&departmentId=${engineeringId}`);

      expect(timesheets.map(({ fullName }) => fullName)).toEqual(['Nguyễn Văn An']);
    });

    it('when HR asks for page 2 of 2, then it has the third employee by name', async () => {
      const response = await get(
        hr,
        '/attendance/timesheets?month=2027-03&page=2&pageSize=2',
      ).expect(200);

      expect(readData<Timesheet[]>(response).map(({ fullName }) => fullName)).toEqual([
        'Trần Thị Mai',
      ]);
      expect(readMeta(response).pagination).toEqual({ page: 2, pageSize: 2, total: 3 });
    });

    it('when the month is not a month, then the request is refused', async () => {
      const response = await get(hr, '/attendance/timesheets?month=2027-13').expect(400);

      expect(readError(response).details).toMatchObject([{ field: 'month' }]);
    });
  });
});

describe('AC-10.02 with a half-day leave, only the other half counts', () => {
  describe('given An is on leave on the morning of 2027-03-10 and works the afternoon', () => {
    beforeEach(async () => {
      await addLeave(anId, '2027-03-10', '2027-03-10', { endHalf: 'MORNING' });
      await addAttendance(anId, ['2027-03-10'], '13:30', '17:30');
    });

    it('when HR opens the month, then it is half a day of leave and half a day worked', async () => {
      const timesheet = await getOf('NV001');

      expect(timesheet).toMatchObject({
        paidLeaveDays: '0.5',
        workedDays: '0.5',
        absentDays: '22',
        lateArrivals: 0,
      });
    });
  });
});

describe('AC-10.03 leave days are shown by type, as paid or unpaid', () => {
  describe('given Bình has annual leave from Friday 2027-03-12 to Monday 2027-03-15 and one unpaid day', () => {
    beforeEach(async () => {
      await addLeave(binhId, '2027-03-12', '2027-03-15');
      await addLeave(binhId, '2027-03-17', '2027-03-17', { type: 'UNPAID' });
      await addLeave(binhId, '2027-03-22', '2027-03-22', { status: 'PENDING' });
    });

    it('when HR opens the month, then it has 2 annual days and 1 unpaid day, without the pending one', async () => {
      const timesheet = await getOf('NV002');

      expect(timesheet).toMatchObject({
        paidLeaveDays: '2',
        unpaidLeaveDays: '1',
        leaveDays: [
          { leaveTypeName: 'Phép năm', paid: true, days: '2' },
          { leaveTypeName: 'Nghỉ không lương', paid: false, days: '1' },
        ],
      });
    });
  });

  describe('given a leave from 2027-02-26 to 2027-03-02 and one from 2027-03-31 to 2027-04-02', () => {
    beforeEach(async () => {
      await addLeave(binhId, '2027-02-26', '2027-03-02');
      await addLeave(binhId, '2027-03-31', '2027-04-02');
    });

    it('when HR opens March, then only the days in March count', async () => {
      const timesheet = await getOf('NV002');

      expect(timesheet?.paidLeaveDays).toBe('3');
    });
  });
});

describe('AC-10.04 counted overtime is shown in three groups', () => {
  describe('given approved overtime 17:00 to 19:00 on 2027-03-10 and a check-out at 18:00', () => {
    beforeEach(async () => {
      await addAttendance(anId, ['2027-03-10'], '07:55', '18:00');
      await addOvertime('2027-03-10', '17:00', '19:00');
    });

    it('when HR opens the month, then it is 1 hour on weekdays', async () => {
      const timesheet = await getOf('NV001');

      expect(timesheet).toMatchObject({
        weekdayOvertimeHours: '1.00',
        restDayOvertimeHours: '0.00',
        publicHolidayOvertimeHours: '0.00',
      });
    });
  });

  describe('given two approved and one pending overtime, all worked', () => {
    beforeEach(async () => {
      await addAttendance(anId, ['2027-03-10', '2027-03-11', '2027-03-12'], '07:55', '22:00');
      await addOvertime('2027-03-10', '17:00', '20:30');
      await addOvertime('2027-03-11', '17:00', '20:20');
      await addOvertime('2027-03-12', '17:00', '20:00', 'PENDING');
    });

    it('when HR opens the month, then the approved 6 hours 50 minutes show as 6.83', async () => {
      const timesheet = await getOf('NV001');

      expect(timesheet?.weekdayOvertimeHours).toBe('6.83');
    });
  });
});

describe('AC-10.05 each person sees their own timesheet', () => {
  describe('given An worked 1 day and Mai (HR) 2 days in March 2027', () => {
    beforeEach(async () => {
      await addAttendance(anId, ['2027-03-10']);
      await addAttendance(hrId, ['2027-03-10', '2027-03-11']);
    });

    it('when An opens March, then it has the totals of An', async () => {
      const response = await get(an, '/me/timesheets/2027-03').expect(200);

      expect(readData(response)).toMatchObject({ fullName: 'Nguyễn Văn An', workedDays: '1' });
    });

    it('when Mai opens March, then it has the totals of Mai', async () => {
      const response = await get(hr, '/me/timesheets/2027-03').expect(200);

      expect(readData(response)).toMatchObject({ fullName: 'Trần Thị Mai', workedDays: '2' });
    });

    it('when An asks for the days of Bình, then it is refused', async () => {
      await get(an, `/attendance/timesheets/${binhId}/2027-03`).expect(403);
    });
  });
});

describe('AC-10.07 the timesheet follows later changes', () => {
  describe('given An has no check-out on 2027-03-11', () => {
    beforeEach(async () => {
      await addAttendance(anId, ['2027-03-10']);
      await addAttendance(anId, ['2027-03-11'], '07:55', null);
    });

    it('when HR corrects the day, then it moves from incomplete to worked', async () => {
      await world
        .http()
        .patch(`/attendance/days/${anId}/2027-03-11`)
        .set('Authorization', hr.token)
        .send({
          checkInAt: toMoment('2027-03-11', '08:00').toISOString(),
          checkOutAt: toMoment('2027-03-11', '17:00').toISOString(),
          note: 'Quên chấm công',
        })
        .expect(200);

      expect(await getOf('NV001')).toMatchObject({ workedDays: '2', incompleteDays: '0' });
    });

    it('when 2027-03-09 becomes a public holiday, then there is one absence less', async () => {
      await addHoliday('Nghỉ bù', '2027-03-09');

      expect(await getOf('NV001')).toMatchObject({
        monthWorkingDays: 22,
        workingDays: 22,
        absentDays: '20',
      });
    });
  });
});

describe('AC-10.08 working days run from the start date to the last working day', () => {
  describe('given An starts on 2027-03-15', () => {
    beforeEach(async () => {
      await world.prisma.employee.update({
        where: { id: anId },
        data: { startDate: toDate('2027-03-15') },
      });
    });

    it('when HR opens March, then 13 of the 23 working days count', async () => {
      expect(await getOf('NV001')).toMatchObject({
        monthWorkingDays: 23,
        workingDays: 13,
        absentDays: '13',
      });
    });
  });

  describe('given An resigned with 2027-03-10 as the last working day', () => {
    beforeEach(async () => {
      await world.prisma.employee.update({
        where: { id: anId },
        data: { status: 'RESIGNED', lastWorkingDay: toDate('2027-03-10') },
      });
      world.setNow('2027-05-03T09:00:00+07:00');
    });

    it('when HR opens March, then the 8 working days up to that day count', async () => {
      expect(await getOf('NV001')).toMatchObject({ monthWorkingDays: 23, workingDays: 8 });
    });

    it('when HR opens April, then An is not listed', async () => {
      expect(await getOf('NV001', '2027-04')).toBeUndefined();
    });
  });
});

describe('AC-10.09 the current month counts up to yesterday', () => {
  describe('given March 2027 is the current month', () => {
    it.each([
      ['2027-03-17T09:00:00+07:00', '2027-03-16', 12],
      ['2027-03-17T00:00:00+07:00', '2027-03-16', 12],
      ['2027-03-16T23:59:59+07:00', '2027-03-15', 11],
      ['2027-03-01T09:00:00+07:00', null, 0],
    ])('when it is %s, then days count up to %s', async (now, countedTo, workingDays) => {
      world.setNow(now);

      expect(await getOf('NV001')).toMatchObject({
        provisional: true,
        countedTo,
        monthWorkingDays: 23,
        workingDays,
        absentDays: String(workingDays),
      });
    });

    it('when HR asks for the next month, then it is refused', async () => {
      world.setNow('2027-03-31T23:59:59+07:00');

      const response = await get(hr, '/attendance/timesheets?month=2027-04').expect(422);

      expect(readError(response).code).toBe('ATTENDANCE_MONTH_IN_FUTURE');
    });
  });
});

describe('AC-10.10 full-day leave wins over a check-in and is flagged', () => {
  describe('given Bình is on annual leave on 2027-03-10 but works 08:30 to 17:00', () => {
    let leaveId: string;

    beforeEach(async () => {
      leaveId = await addLeave(binhId, '2027-03-10', '2027-03-10');
      await addAttendance(binhId, ['2027-03-10'], '08:30', '17:00');
    });

    it('when HR opens the month, then the day is leave and flagged', async () => {
      expect(await getOf('NV002')).toMatchObject({
        paidLeaveDays: '1',
        workedDays: '0',
        lateArrivals: 0,
        checkedInOnLeaveDates: ['2027-03-10'],
      });
    });

    it('when HR cancels the leave, then the day is worked', async () => {
      await world
        .http()
        .post(`/leave/requests/${leaveId}/cancel`)
        .set('Authorization', hr.token)
        .expect(200);

      expect(await getOf('NV002')).toMatchObject({
        paidLeaveDays: '0',
        workedDays: '1',
        checkedInOnLeaveDates: [],
      });
    });
  });
});

describe('AC-10.11 work on a rest day is overtime only', () => {
  describe('given An works Saturday 2027-03-13 from 08:00 to 12:00 with approved overtime', () => {
    beforeEach(async () => {
      await addAttendance(anId, ['2027-03-13'], '08:00', '12:00');
      await addOvertime('2027-03-13', '08:00', '12:00');
    });

    it('when HR opens the month, then it is 0 days worked and 4 hours on rest days', async () => {
      expect(await getOf('NV001')).toMatchObject({
        workedDays: '0',
        restDayOvertimeHours: '4.00',
      });
    });

    it('when the day becomes a public holiday, then the hours move to that group', async () => {
      await addHoliday('Lễ', '2027-03-13');

      expect(await getOf('NV001')).toMatchObject({
        restDayOvertimeHours: '0.00',
        publicHolidayOvertimeHours: '4.00',
      });
    });
  });
});

describe('AC-10.12 HR sees what stops the export of a month', () => {
  describe('given nothing is pending in March 2027', () => {
    it('when HR opens the month, then it can be exported', async () => {
      expect(await getMonth()).toMatchObject({
        monthWorkingDays: 23,
        pendingCorrections: 0,
        pendingOvertime: 0,
        pendingLeave: 0,
        missingCheckOuts: [],
        canExport: true,
      });
    });

    it('when it is the first day of the month, then it cannot be exported yet', async () => {
      world.setNow('2027-03-01T09:00:00+07:00');

      expect((await getMonth()).canExport).toBe(false);
    });

    it.each([
      ['correction', () => addPendingCorrection('2027-03-31'), { pendingCorrections: 1 }],
      [
        'overtime',
        () => addOvertime('2027-03-01', '17:00', '19:00', 'PENDING'),
        { pendingOvertime: 1 },
      ],
      [
        'leave',
        () => addLeave(anId, '2027-03-31', '2027-04-02', { status: 'PENDING' }),
        { pendingLeave: 1 },
      ],
    ])('when one %s request is pending, then it stops the export', async (_kind, add, expected) => {
      await add();

      expect(await getMonth()).toMatchObject({ ...expected, canExport: false });
    });
  });

  describe('given a day without a check-out', () => {
    it.each([
      ['a working day', '2027-03-11'],
      ['a rest day', '2027-03-13'],
    ])('when it is %s, then it is listed and stops the export', async (_case, date) => {
      await addAttendance(anId, [date], '07:55', null);

      expect(await getMonth()).toMatchObject({
        missingCheckOuts: [{ employeeId: anId, fullName: 'Nguyễn Văn An', date }],
        canExport: false,
      });
    });

    it('when the day is full-day leave, then it does not stop the export', async () => {
      await addLeave(anId, '2027-03-11', '2027-03-11');
      await addAttendance(anId, ['2027-03-11'], '07:55', null);

      expect(await getMonth()).toMatchObject({ missingCheckOuts: [], canExport: true });
    });
  });

  describe('given today is 2027-03-17 and requests for later days are pending', () => {
    beforeEach(async () => {
      world.setNow('2027-03-17T09:00:00+07:00');
      await addLeave(anId, '2027-03-25', '2027-03-25', { status: 'PENDING' });
      await addOvertime('2027-03-17', '17:00', '19:00', 'PENDING');
      await addAttendance(anId, ['2027-03-17'], '07:55', null);
    });

    it('when HR opens the month, then they do not stop the export', async () => {
      expect(await getMonth()).toMatchObject({
        pendingLeave: 0,
        pendingOvertime: 0,
        missingCheckOuts: [],
        canExport: true,
      });
    });
  });
});

describe('AC-10.14 public holidays on Monday to Friday are shown', () => {
  describe('given a public holiday on Thursday 2027-09-02', () => {
    beforeEach(async () => {
      world.setNow('2027-10-01T09:00:00+07:00');
      await addHoliday('Quốc khánh', '2027-09-02');
    });

    it('when HR opens September 2027, then An has 1 public holiday outside the working days', async () => {
      expect(await getOf('NV001', '2027-09')).toMatchObject({
        publicHolidays: 1,
        monthWorkingDays: 21,
        workingDays: 21,
      });
    });
  });
});

describe('AC-10.15 HR sees each day behind the totals', () => {
  describe('given An is absent on 2027-03-09, worked 2027-03-10 with overtime, and has no check-out on 2027-03-11', () => {
    beforeEach(async () => {
      await addAttendance(anId, ['2027-03-10'], '13:30', '18:00');
      await addLeave(anId, '2027-03-10', '2027-03-10', { endHalf: 'MORNING' });
      await addOvertime('2027-03-10', '17:00', '19:00');
      await addAttendance(anId, ['2027-03-11'], '07:55', null);
    });

    it('when HR opens An, then each day has its status, leave and overtime', async () => {
      const { timesheet, canCorrect, days } = await getDays(anId);

      expect(timesheet).toMatchObject({ fullName: 'Nguyễn Văn An', workedDays: '0.5' });
      expect(canCorrect).toBe(true);
      expect(days).toHaveLength(31);
      expect(days[8]).toMatchObject({ date: '2027-03-09', status: 'ABSENT', leaves: [] });
      expect(days[9]).toMatchObject({
        date: '2027-03-10',
        status: 'PRESENT',
        late: false,
        leaves: [{ leaveTypeName: 'Phép năm', paid: true, part: 'MORNING' }],
        overtimeMinutes: 60,
      });
      expect(days[10]).toMatchObject({ date: '2027-03-11', status: 'INCOMPLETE' });
    });

    it('when HR opens their own days with another HR user active, then they cannot correct them', async () => {
      await world.addActor('hr2@emmaworks.store', 'HR');

      expect((await getDays(hrId)).canCorrect).toBe(false);
    });

    it('when the employee does not exist, then it is not found', async () => {
      await get(hr, `/attendance/timesheets/${randomUUID()}/2027-03`).expect(404);
    });
  });
});

describe('AC-10.13 approved morning leave is not a late arrival in the attendance lists', () => {
  describe('given An checks in at 13:30 on 2027-03-10, on an 08:00 shift', () => {
    beforeEach(async () => {
      world.setNow('2027-03-10T18:00:00+07:00');
      await addAttendance(anId, ['2027-03-10'], '13:30', '17:30');
    });

    it.each([
      ['morning leave', { endHalf: 'MORNING' as const }, false],
      ['full-day leave', {}, false],
      ['afternoon leave', { startHalf: 'AFTERNOON' as const }, true],
      [
        'a pending morning leave',
        { endHalf: 'MORNING' as const, status: 'PENDING' as const },
        true,
      ],
    ])('when An has %s, then late in the daily list is %s', async (_case, leave, late) => {
      await addLeave(anId, '2027-03-10', '2027-03-10', leave);

      const response = await get(hr, '/attendance/days?date=2027-03-10&q=NV001').expect(200);

      expect(readData<{ late: boolean }[]>(response)[0].late).toBe(late);
    });

    it.each([
      ['today', '/me/attendance/today'],
      ['the month', '/me/attendance-months/2027-03'],
    ])('when An with morning leave opens %s, then the day is not late', async (_case, path) => {
      await addLeave(anId, '2027-03-10', '2027-03-10', { endHalf: 'MORNING' });

      const data = readData<{ late?: boolean; days?: { late: boolean }[] }>(
        await get(an, path).expect(200),
      );

      expect(data.days?.at(-1)?.late ?? data.late).toBe(false);
    });
  });
});

describe('AC-16.02 the monthly timesheet covers the pay period', () => {
  describe('given the cut-off day is 25 from January 2027', () => {
    beforeEach(async () => {
      await world.prisma.payPeriodCutOff.create({ data: { fromMonth: '2027-01', cutOffDay: 25 } });
      // An started before the period, so all its days count.
      await world.prisma.employee.update({
        where: { id: anId },
        data: { startDate: toDate('2027-01-04') },
      });
    });

    it('when HR opens March 2027, then it runs from 26 February to 25 March with 20 working days', async () => {
      expect(await getMonth()).toMatchObject({
        from: '2027-02-26',
        to: '2027-03-25',
        monthWorkingDays: 20,
      });
      expect(await getOf('NV001')).toMatchObject({
        from: '2027-02-26',
        to: '2027-03-25',
        countedTo: '2027-03-25',
        provisional: false,
        monthWorkingDays: 20,
        workingDays: 20,
      });
    });

    it('when An worked on the days around both ends, then only those inside count', async () => {
      await addAttendance(anId, ['2027-02-25', '2027-02-26', '2027-03-25', '2027-03-26']);

      expect(await getOf('NV001')).toMatchObject({ workedDays: '2', absentDays: '18' });
      expect((await getOf('NV001', '2027-02'))?.workedDays).toBe('1');
    });

    it('when HR opens the days of An, then the first is 26 February and the last 25 March', async () => {
      const { days } = await getDays(anId);

      expect(days[0].date).toBe('2027-02-26');
      expect(days.at(-1)?.date).toBe('2027-03-25');
    });

    it('when a check-out is missing on 26 March, then March can still be exported', async () => {
      await addAttendance(anId, ['2027-03-26'], '07:55', null);

      expect((await getMonth()).canExport).toBe(true);
    });

    it('when today is 26 March, then April is the current period and counts no day yet', async () => {
      world.setNow('2027-03-26T09:00:00+07:00');

      expect(await getOf('NV001', '2027-04')).toMatchObject({
        from: '2027-03-26',
        to: '2027-04-25',
        countedTo: null,
        provisional: true,
      });
    });

    it('when HR opens May on 26 March, then it is refused, as that period has not started', async () => {
      world.setNow('2027-03-26T09:00:00+07:00');

      await get(hr, '/attendance/timesheets?month=2027-05').expect(422);
    });

    it('when An opens their totals, then they cover the pay period', async () => {
      const response = await get(an, '/me/timesheets/2027-03').expect(200);

      expect(readData(response)).toMatchObject({ from: '2027-02-26', to: '2027-03-25' });
    });

    it('when An opens their days, then they cover the pay period', async () => {
      const month = await get(an, '/me/attendance-months/2027-03').expect(200);

      const { days, ...period } = readData<{ days: { date: string }[] }>(month);
      expect(period).toEqual({ month: '2027-03', from: '2027-02-26', to: '2027-03-25' });
      expect(days).toHaveLength(28);
    });
  });

  describe('given no cut-off day was ever set', () => {
    it('when HR opens March 2027, then it is the calendar month as before', async () => {
      expect(await getMonth()).toMatchObject({
        from: '2027-03-01',
        to: '2027-03-31',
        monthWorkingDays: 23,
      });
    });
  });
});
