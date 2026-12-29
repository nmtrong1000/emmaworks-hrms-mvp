import { type Actor, TestWorld, readData, readError } from './support/world';

interface LeaveType {
  id: string;
  code: string | null;
  name: string;
  color: string;
}

interface CalendarMonth {
  month: string;
  days: { date: string; type: string; name: string | null }[];
  leaves: {
    leaveRequestId: string;
    employeeName: string;
    departmentId: string | null;
    positionId: string | null;
    startDate: string;
    endDate: string;
    leaveType: { name: string; color: string } | null;
  }[];
  birthdays: {
    date: string;
    employeeName: string;
    departmentId: string | null;
    positionId: string | null;
  }[];
}

interface Leave {
  from: string;
  to: string;
  type?: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
}

const world = new TestWorld();
let admin: Actor;
let hr: Actor;
let an: Actor;
let anId: string;
let binhId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-09-08T09:00:00+07:00');
  admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
  const maiId = await addEmployee('NV100', 'Trần Thị Mai', 'mai@emmaworks.store');
  hr = await world.addActor('mai@emmaworks.store', 'HR', maiId);
  anId = await addEmployee('NV001', 'Nguyễn Văn An', 'an@emmaworks.store');
  an = await world.addActor('an@emmaworks.store', 'EMPLOYEE', anId);
  binhId = await addEmployee('NV003', 'Phạm Văn Bình', 'binh@emmaworks.store');
});

function addEmployee(code: string, fullName: string, workEmail: string): Promise<string> {
  return world.addEmployee({ code, fullName, workEmail });
}

async function addLeave(employeeId: string, leave: Leave): Promise<string> {
  const request = await world.prisma.leaveRequest.create({
    data: {
      employee: { connect: { id: employeeId } },
      leaveType: { connect: { code: leave.type ?? 'ANNUAL' } },
      startDate: new Date(`${leave.from}T00:00:00.000Z`),
      startHalf: 'MORNING',
      endDate: new Date(`${leave.to}T00:00:00.000Z`),
      endHalf: 'AFTERNOON',
      reason: 'Việc gia đình',
      status: leave.status ?? 'APPROVED',
    },
  });
  return request.id;
}

async function addCalendarEntry(name: string, type: string, from: string, to = from) {
  await world
    .http()
    .post('/administration/working-calendar-entries')
    .set('Authorization', admin.token)
    .send({ name, type, startDate: from, endDate: to })
    .expect(201);
}

async function setBirth(employeeId: string, dateOfBirth: string): Promise<void> {
  await world.prisma.employee.update({
    where: { id: employeeId },
    data: { dateOfBirth: new Date(`${dateOfBirth}T00:00:00.000Z`) },
  });
}

function askMonth(actor: Actor, month: string) {
  return world.http().get(`/leave/calendar-months/${month}`).set('Authorization', actor.token);
}

async function getMonth(actor: Actor, month = '2027-09'): Promise<CalendarMonth> {
  return readData<CalendarMonth>(await askMonth(actor, month).expect(200));
}

async function findType(code: string): Promise<LeaveType> {
  const response = await world.http().get('/leave/types').set('Authorization', admin.token);
  const type = readData<LeaveType[]>(response).find((item) => item.code === code);
  if (type === undefined) throw new Error(`No leave type ${code}`);
  return type;
}

function changeType(id: string, body: Record<string, unknown>) {
  return world.http().patch(`/leave/types/${id}`).set('Authorization', admin.token).send(body);
}

function addType(body: Record<string, unknown>) {
  return world
    .http()
    .post('/leave/types')
    .set('Authorization', admin.token)
    .send({
      name: 'Nghỉ hiếu hỷ',
      maxDaysPerRequest: '3',
      paid: true,
      attachmentsAllowed: true,
      ...body,
    });
}

describe('AC-8.01 the calendar has the leave of the month', () => {
  describe('given the weeks of September 2027 run from 2027-08-30 to 2027-10-03', () => {
    it('when An opens September, then the days are those whole weeks', async () => {
      const { month, days } = await getMonth(an);

      expect(month).toBe('2027-09');
      expect(days).toHaveLength(35);
      expect(days[0].date).toBe('2027-08-30');
      expect(days.at(-1)?.date).toBe('2027-10-03');
    });

    it.each([
      ['ends the Friday before', '2027-08-26', '2027-08-27', 0],
      ['ends on the first day', '2027-08-27', '2027-08-30', 1],
      ['is inside', '2027-09-08', '2027-09-10', 1],
      ['covers the whole month', '2027-08-02', '2027-11-30', 1],
      ['starts on the last Friday', '2027-10-01', '2027-10-04', 1],
      ['starts the Monday after', '2027-10-04', '2027-10-05', 0],
    ])(
      'when a leave %s, then the calendar has %s to %s %i time',
      async (_name, from, to, count) => {
        await addLeave(binhId, { from, to });

        const { leaves } = await getMonth(an);

        expect(leaves).toHaveLength(count);
      },
    );

    it('when several people are off, then they come by start date, then name', async () => {
      await addLeave(binhId, { from: '2027-09-08', to: '2027-09-08' });
      await addLeave(anId, { from: '2027-09-08', to: '2027-09-08' });
      await addLeave(binhId, { from: '2027-09-06', to: '2027-09-07' });

      const { leaves } = await getMonth(an);

      expect(leaves.map(({ employeeName, startDate }) => [startDate, employeeName])).toEqual([
        ['2027-09-06', 'Phạm Văn Bình'],
        ['2027-09-08', 'Nguyễn Văn An'],
        ['2027-09-08', 'Phạm Văn Bình'],
      ]);
    });
  });
});

describe('AC-8.03 only HR gets the leave type', () => {
  describe('given Bình is on sick leave from 2027-09-06 to 2027-09-07', () => {
    beforeEach(async () => {
      await addLeave(binhId, { from: '2027-09-06', to: '2027-09-07', type: 'SICK' });
    });

    it('when HR opens September, then the leave has its type and color', async () => {
      const { leaves } = await getMonth(hr);

      expect(leaves[0].leaveType).toEqual({ name: 'Nghỉ ốm', color: '#c25700' });
    });

    it('when HR opens September, then the leave has the department and position of Bình', async () => {
      const { departmentId, positionId } = await world.prisma.employee.findUniqueOrThrow({
        where: { id: binhId },
      });

      const { leaves } = await getMonth(hr);

      expect(leaves[0]).toMatchObject({ departmentId, positionId });
    });

    it('when An opens September, then the answer has no trace of the type', async () => {
      const response = await askMonth(an, '2027-09').expect(200);

      expect(readData<CalendarMonth>(response).leaves).toEqual([
        {
          leaveRequestId: expect.any(String) as string,
          employeeName: 'Phạm Văn Bình',
          departmentId: null,
          positionId: null,
          startDate: '2027-09-06',
          endDate: '2027-09-07',
          leaveType: null,
        },
      ]);
    });
  });
});

describe('AC-8.04 only approved leave of active employees is on the calendar', () => {
  describe('given Bình has one request on 2027-09-15', () => {
    it.each([
      ['PENDING', 0],
      ['APPROVED', 1],
      ['REJECTED', 0],
      ['CANCELLED', 0],
    ] as const)('when it is %s, then HR sees it %i time', async (status, count) => {
      await addLeave(binhId, { from: '2027-09-15', to: '2027-09-15', status });

      const { leaves } = await getMonth(hr);

      expect(leaves).toHaveLength(count);
    });
  });

  describe('given An has approved leave on 2027-09-15', () => {
    let id: string;

    beforeEach(async () => {
      id = await addLeave(anId, { from: '2027-09-15', to: '2027-09-15' });
    });

    it('when An cancels it, then it is gone', async () => {
      await world
        .http()
        .post(`/me/leave-requests/${id}/cancel`)
        .set('Authorization', an.token)
        .expect(200);

      expect((await getMonth(hr)).leaves).toEqual([]);
    });
  });

  describe('given Bình was off on 2027-09-06', () => {
    beforeEach(async () => {
      await addLeave(binhId, { from: '2027-09-06', to: '2027-09-06' });
    });

    it('when HR sets Bình to resigned, then the past leave is gone for HR too', async () => {
      await world
        .http()
        .post(`/employees/${binhId}/resign`)
        .set('Authorization', hr.token)
        .send({ lastWorkingDay: '2027-09-30' })
        .expect(200);

      expect((await getMonth(hr)).leaves).toEqual([]);
    });
  });
});

describe('AC-8.05 the calendar has the holidays and make-up working days', () => {
  describe('given Quốc khánh on 2027-09-02 and 03, and a make-up day on 2027-09-11', () => {
    beforeEach(async () => {
      await addCalendarEntry('Quốc khánh', 'DAY_OFF', '2027-09-02', '2027-09-03');
      await addCalendarEntry('Làm bù Quốc khánh', 'WORKING_DAY', '2027-09-11');
    });

    it.each([
      ['2027-09-01', 'WORKING_DAY', null],
      ['2027-09-02', 'DAY_OFF', 'Quốc khánh'],
      ['2027-09-03', 'DAY_OFF', 'Quốc khánh'],
      ['2027-09-04', 'REST_DAY', null],
      ['2027-09-11', 'WORKING_DAY', 'Làm bù Quốc khánh'],
    ])('when An opens September, then %s is %s, named %s', async (date, type, name) => {
      const { days } = await getMonth(an);

      expect(days.find((day) => day.date === date)).toEqual({ date, type, name });
    });
  });
});

describe('AC-8.06 the calendar runs from last year to next year', () => {
  describe('given today is 2027-09-08', () => {
    it.each(['2026-01', '2028-12'])('when An opens %s, then it opens', async (month) => {
      const response = await askMonth(an, month);

      expect(response.status).toBe(200);
    });

    it.each(['2025-12', '2029-01'])('when HR opens %s, then it is refused', async (month) => {
      const response = await askMonth(hr, month).expect(422);

      expect(readError(response).code).toBe('LEAVE_CALENDAR_OUT_OF_RANGE');
    });

    it('when An asks for month 13, then it is refused as invalid', async () => {
      const response = await askMonth(an, '2027-13').expect(400);

      expect(readError(response).details).toMatchObject([{ field: 'month' }]);
    });
  });

  describe('given the year changes to 2028 in Vietnam, seven hours before UTC', () => {
    it.each([
      ['2027-12-31T23:59:00+07:00', 422],
      ['2028-01-01T00:00:00+07:00', 200],
    ])('when An opens 2029-01 at %s, then the answer is %i', async (now, status) => {
      world.setNow(now);

      const response = await askMonth(an, '2029-01');

      expect(response.status).toBe(status);
    });
  });
});

describe('AC-8.09 everyone sees the birthdays of active employees', () => {
  describe('given Bình was born on 1995-09-15, and nobody else has a date of birth', () => {
    beforeEach(() => setBirth(binhId, '1995-09-15'));

    it('when An opens September, then the only birthday is on 2027-09-15', async () => {
      const { birthdays } = await getMonth(an);

      expect(birthdays).toEqual([
        {
          date: '2027-09-15',
          employeeName: 'Phạm Văn Bình',
          departmentId: null,
          positionId: null,
        },
      ]);
    });

    it('when HR opens September, then the birthday has the department and position of Bình', async () => {
      const { departmentId, positionId } = await world.prisma.employee.findUniqueOrThrow({
        where: { id: binhId },
      });

      const { birthdays } = await getMonth(hr);

      expect(birthdays[0]).toMatchObject({ departmentId, positionId });
    });

    it('when An opens September, then the answer never has the year of birth', async () => {
      const response = await askMonth(an, '2027-09').expect(200);

      expect(JSON.stringify(readData(response))).not.toContain('1995');
    });

    it('when HR opens September 2028, then the birthday is in that year', async () => {
      const { birthdays } = await getMonth(hr, '2028-09');

      expect(birthdays).toMatchObject([{ date: '2028-09-15', employeeName: 'Phạm Văn Bình' }]);
    });

    it('when HR sets Bình to resigned, then the birthday is gone', async () => {
      await world
        .http()
        .post(`/employees/${binhId}/resign`)
        .set('Authorization', hr.token)
        .send({ lastWorkingDay: '2027-09-30' })
        .expect(200);

      expect((await getMonth(hr)).birthdays).toEqual([]);
    });
  });

  describe('given An was born on 1990-01-01 and Bình on 1992-12-31', () => {
    beforeEach(async () => {
      await setBirth(anId, '1990-01-01');
      await setBirth(binhId, '1992-12-31');
    });

    it('when An opens December 2027, then the last week has both, by date', async () => {
      const { birthdays } = await getMonth(an, '2027-12');

      expect(birthdays).toMatchObject([
        { date: '2027-12-31', employeeName: 'Phạm Văn Bình' },
        { date: '2028-01-01', employeeName: 'Nguyễn Văn An' },
      ]);
    });
  });
});

describe('AC-8.10 Admin picks the color of a leave type', () => {
  describe('given the default leave types', () => {
    it.each([
      ['ANNUAL', '#0b6bcb'],
      ['PERSONAL_MARRIAGE', '#7b3fa0'],
      ['PERSONAL_CHILD_MARRIAGE', '#c2185b'],
      ['PERSONAL_BEREAVEMENT', '#5f6368'],
      ['SICK', '#c25700'],
      ['MATERNITY', '#00796b'],
      ['UNPAID', '#7a4a2b'],
    ])('when Admin lists the types, then %s is %s', async (code, color) => {
      const type = await findType(code);

      expect(type.color).toBe(color);
    });

    it('when Admin sets sick leave to green, then it is saved', async () => {
      const { id } = await findType('SICK');

      const response = await changeType(id, { color: '#2e7d32' }).expect(200);

      expect(readData(response)).toMatchObject({ name: 'Nghỉ ốm', color: '#2e7d32' });
    });

    it('when Admin sets sick leave to green, then the audit log has both colors', async () => {
      const { id } = await findType('SICK');

      await changeType(id, { color: '#2e7d32' }).expect(200);

      const entry = await world.prisma.auditLogEntry.findFirstOrThrow({ where: { entityId: id } });
      expect(entry.changes).toEqual([{ field: 'color', old: '#c25700', new: '#2e7d32' }]);
    });

    it.each(['green', '#2e7', '#2E7D32'])(
      'when Admin sets the color %s, then it is refused',
      async (color) => {
        const { id } = await findType('SICK');

        const response = await changeType(id, { color }).expect(400);

        expect(readError(response).details).toMatchObject([{ field: 'color', code: 'matches' }]);
      },
    );

    it('when Admin adds a pink type, then it is pink', async () => {
      const response = await addType({ color: '#c2185b' }).expect(201);

      expect(readData(response)).toMatchObject({ name: 'Nghỉ hiếu hỷ', color: '#c2185b' });
    });

    it('when Admin adds a type without a color, then it is gray', async () => {
      const response = await addType({}).expect(201);

      expect(readData(response)).toMatchObject({ color: '#5f6368' });
    });
  });
});
