import request from 'supertest';
import type { Role } from '@api/common/auth/role';
import { type Actor, TestWorld, readData, readError } from './support/world';

interface Person {
  readonly employeeId: string;
  readonly actor: Actor;
}

type Name = 'an' | 'lan' | 'mai' | 'hung' | 'hoa';

const PEOPLE: Readonly<Record<Name, { code: string; fullName: string; role: Role }>> = {
  an: { code: 'NV001', fullName: 'Nguyễn Văn An', role: 'EMPLOYEE' },
  lan: { code: 'HR001', fullName: 'Lê Thị Lan', role: 'HR' },
  mai: { code: 'HR002', fullName: 'Trần Thị Mai', role: 'HR' },
  hung: { code: 'QL001', fullName: 'Phạm Văn Hùng', role: 'MANAGER' },
  hoa: { code: 'QL002', fullName: 'Đỗ Thị Hoa', role: 'MANAGER' },
};

const REQUESTS = ['profile change', 'leave', 'correction', 'overtime'] as const;
type RequestKind = (typeof REQUESTS)[number];

const DECIDE_PATH: Readonly<Record<RequestKind, string>> = {
  'profile change': '/employees/profile-change-requests',
  leave: '/leave/requests',
  correction: '/attendance/correction-requests',
  overtime: '/attendance/overtime-requests',
};

const world = new TestWorld();
let admin: Actor;
let people: Record<Name, Person>;
let shiftId: string;
let unpaidLeaveId: string;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  world.setNow('2027-01-14T20:00:00+07:00');
  admin = await world.addActor('admin@emmaworks.store', 'ADMIN');
  shiftId = await world.addShift();
  const added: Partial<Record<Name, Person>> = {};
  for (const name of Object.keys(PEOPLE) as Name[]) {
    added[name] = await addPerson(name);
  }
  people = added as Record<Name, Person>;
  const types = readData<{ id: string; code: string | null }[]>(
    await get(admin, '/leave/types').expect(200),
  );
  unpaidLeaveId = types.find(({ code }) => code === 'UNPAID')?.id ?? 'missing';
});

async function addPerson(name: Name): Promise<Person> {
  const { code, fullName, role } = PEOPLE[name];
  const workEmail = `${name}@emmaworks.store`;
  const employeeId = await world.addEmployee({ code, fullName, workEmail });
  await world.prisma.employee.update({
    where: { id: employeeId },
    data: { startDate: new Date('2026-01-05T00:00:00.000Z'), contractType: 'DEFINITE_TERM' },
  });
  await world.prisma.shiftAssignment.create({
    data: { employeeId, shiftId, effectiveFrom: new Date('2026-01-05T00:00:00.000Z') },
  });
  return { employeeId, actor: await world.addActor(workEmail, role, employeeId) };
}

function get(actor: Actor, path: string) {
  return world.http().get(path).set('Authorization', actor.token);
}

function post(actor: Actor, path: string, body: object = {}) {
  return world.http().post(path).set('Authorization', actor.token).send(body);
}

function patch(actor: Actor, path: string, body: object) {
  return world.http().patch(path).set('Authorization', actor.token).send(body);
}

async function sendRequest(kind: RequestKind, by: Name): Promise<string> {
  const { actor } = people[by];
  const response = await {
    'profile change': () => post(actor, '/me/profile-change-requests', { phone: '0901234567' }),
    leave: () =>
      post(actor, '/me/leave-requests', {
        leaveTypeId: unpaidLeaveId,
        startDate: '2027-01-18',
        startHalf: 'MORNING',
        endDate: '2027-01-18',
        endHalf: 'AFTERNOON',
        reason: 'Việc gia đình',
      }),
    correction: () =>
      post(actor, '/me/correction-requests', {
        workDate: '2027-01-14',
        proposedCheckInAt: '2027-01-14T01:00:00.000Z',
        proposedCheckOutAt: '2027-01-14T10:00:00.000Z',
        reason: 'Quên chấm công',
      }),
    overtime: () =>
      post(actor, '/me/overtime-requests', {
        workDate: '2027-01-14',
        startAt: '2027-01-14T10:00:00.000Z',
        endAt: '2027-01-14T12:00:00.000Z',
        reason: 'Hoàn thành công việc',
      }),
  }[kind]();
  expect(response.status).toBe(201);
  return readData<{ id: string }>(response).id;
}

async function setStatus(name: Name, status: 'ACTIVE' | 'DEACTIVATED'): Promise<void> {
  await world.prisma.userAccount.update({
    where: { id: people[name].actor.accountId },
    data: { status },
  });
}

function changeRole(name: Name, role: Role) {
  return patch(admin, `/administration/user-accounts/${people[name].actor.accountId}`, { role });
}

function resign(by: Name, name: Name) {
  return post(people[by].actor, `/employees/${people[name].employeeId}/resign`, {
    lastWorkingDay: '2027-03-31',
  });
}

describe('AC-18.01 Admin invites a Manager and changes roles between Employee, HR and Manager', () => {
  describe('given Bình has a profile and no account', () => {
    let binhId: string;

    beforeEach(async () => {
      binhId = await world.addEmployee({
        code: 'NV009',
        fullName: 'Lê Văn Bình',
        workEmail: 'binh@emmaworks.store',
      });
    });

    it('when Admin invites him as Manager, then his account and Cognito have the role', async () => {
      await post(admin, `/employees/${binhId}/account`, { role: 'MANAGER', language: 'VI' }).expect(
        201,
      );

      const account = await world.prisma.userAccount.findUniqueOrThrow({
        where: { employeeId: binhId },
      });
      expect(account.role).toBe('MANAGER');
      expect(world.directory.findByEmail('binh@emmaworks.store')?.role).toBe('MANAGER');
    });
  });

  describe('given Hùng and Hoa are Managers, Mai is HR and An is an Employee', () => {
    it.each<[Name, Role]>([
      ['an', 'MANAGER'],
      ['mai', 'MANAGER'],
      ['hung', 'HR'],
      ['hung', 'EMPLOYEE'],
    ])('when Admin changes the role of %s to %s, then it is saved', async (name, role) => {
      const response = await changeRole(name, role).expect(200);

      expect(readData<{ role: string }>(response).role).toBe(role);
      expect(world.directory.findByEmail(`${name}@emmaworks.store`)?.role).toBe(role);
    });
  });
});

describe('AC-18.03 the only active Manager stays an active Manager', () => {
  describe('given Hùng is the only active Manager', () => {
    beforeEach(async () => {
      await setStatus('hoa', 'DEACTIVATED');
    });

    it.each<Role>(['HR', 'EMPLOYEE'])(
      'when Admin changes his role to %s, then it is refused',
      async (role) => {
        const response = await changeRole('hung', role).expect(422);

        expect(readError(response).code).toBe('ADMINISTRATION_LAST_MANAGER');
        expect(world.directory.findByEmail('hung@emmaworks.store')?.role).toBe('MANAGER');
      },
    );

    it('when Admin deactivates him, then it is refused', async () => {
      const path = `/administration/user-accounts/${people.hung.actor.accountId}/deactivate`;

      const response = await post(admin, path).expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_LAST_MANAGER');
      expect(world.directory.findByEmail('hung@emmaworks.store')?.enabled).toBe(true);
    });

    it('when Hoa, whose login still works for an hour, sets him to resigned, then it is refused', async () => {
      const response = await resign('hoa', 'hung').expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_LAST_MANAGER');
      const hung = await world.prisma.employee.findUniqueOrThrow({
        where: { id: people.hung.employeeId },
      });
      expect(hung.status).toBe('ACTIVE');
    });
  });

  describe('given Hùng and Hoa are active Managers', () => {
    it('when Admin changes both to HR at once, then one stays a Manager', async () => {
      const second = await world.startSecondApp();

      const responses = await Promise.all([
        changeRole('hung', 'HR'),
        request(second.getHttpServer())
          .patch(`/administration/user-accounts/${people.hoa.actor.accountId}`)
          .set('Authorization', admin.token)
          .send({ role: 'HR' }),
      ]).finally(() => second.close());

      expect(responses.map(({ status }) => status).sort()).toEqual([200, 422]);
      const managers = await world.prisma.userAccount.count({ where: { role: 'MANAGER' } });
      expect(managers).toBe(1);
    });

    it('when Admin deactivates Hùng, then he is deactivated', async () => {
      const path = `/administration/user-accounts/${people.hung.actor.accountId}/deactivate`;

      const response = await post(admin, path).expect(200);

      expect(readData<{ status: string }>(response).status).toBe('DEACTIVATED');
    });
  });
});

describe('AC-18.04 HR decides the requests of Employees, a Manager those of everyone', () => {
  describe('given An, Mai and Hoa can each send a request', () => {
    const CASES = REQUESTS.flatMap((kind) =>
      (['an', 'mai', 'hoa'] as const).map((sender) => ({ kind, sender })),
    );

    it.each(CASES)(
      'when Manager Hùng approves the $kind request of $sender, then it is approved',
      async ({ kind, sender }) => {
        const id = await sendRequest(kind, sender);

        const response = await post(people.hung.actor, `${DECIDE_PATH[kind]}/${id}/approve`);

        expect(readData<{ status: string }>(response).status).toBe('APPROVED');
      },
    );

    it.each(REQUESTS)(
      'when HR user Lan approves the %s request of An, then it is approved',
      async (kind) => {
        const id = await sendRequest(kind, 'an');

        const response = await post(people.lan.actor, `${DECIDE_PATH[kind]}/${id}/approve`);

        expect(readData<{ status: string }>(response).status).toBe('APPROVED');
      },
    );

    it.each(CASES.filter(({ sender }) => sender !== 'an'))(
      'when HR user Lan approves the $kind request of $sender, then it is refused',
      async ({ kind, sender }) => {
        const id = await sendRequest(kind, sender);

        const response = await post(people.lan.actor, `${DECIDE_PATH[kind]}/${id}/approve`);

        expect(response.status).toBe(422);
      },
    );

    it.each(CASES.filter(({ sender }) => sender !== 'an'))(
      'when HR user Lan rejects the $kind request of $sender, then it is refused',
      async ({ kind, sender }) => {
        const id = await sendRequest(kind, sender);

        const response = await post(people.lan.actor, `${DECIDE_PATH[kind]}/${id}/reject`, {
          reason: 'Trùng lịch dự án',
        });

        expect(response.status).toBe(422);
      },
    );
  });
});

describe('AC-18.05 a Manager approves their own request and the audit log says so', () => {
  describe('given Hùng is a Manager', () => {
    it.each(REQUESTS)(
      'when he approves his own %s request, then it is self-approved in the audit log',
      async (kind) => {
        const id = await sendRequest(kind, 'hung');

        const response = await post(people.hung.actor, `${DECIDE_PATH[kind]}/${id}/approve`);

        expect(readData(response)).toMatchObject({ status: 'APPROVED', selfApproved: true });
        const entry = await world.prisma.auditLogEntry.findFirstOrThrow({
          where: { entityId: id, action: 'UPDATE' },
        });
        expect(entry.changes).toContainEqual({ field: 'selfApproved', old: false, new: true });
      },
    );
  });
});

describe('AC-18.06 an HR user never approves their own request', () => {
  describe('given Mai is the only active HR user', () => {
    beforeEach(async () => {
      await setStatus('lan', 'DEACTIVATED');
    });

    it.each(REQUESTS)('when she approves her own %s request, then it is refused', async (kind) => {
      const id = await sendRequest(kind, 'mai');

      const response = await post(people.mai.actor, `${DECIDE_PATH[kind]}/${id}/approve`);

      expect(response.status).toBe(422);
    });
  });

  describe('given Mai was a Manager and is HR now, with a token of before', () => {
    beforeEach(async () => {
      await world.prisma.userAccount.update({
        where: { id: people.hoa.actor.accountId },
        data: { role: 'HR' },
      });
    });

    it('when she approves her own leave request, then it is refused', async () => {
      const id = await sendRequest('leave', 'hoa');

      const response = await post(people.hoa.actor, `/leave/requests/${id}/approve`);

      expect(response.status).toBe(422);
    });
  });
});

describe('AC-18.07 HR sees the requests they cannot decide', () => {
  describe('given An, Mai and Hùng each sent a request of each kind', () => {
    beforeEach(async () => {
      for (const kind of REQUESTS) {
        for (const sender of ['an', 'mai', 'hung'] as const) {
          await sendRequest(kind, sender);
        }
      }
    });

    it.each(REQUESTS)(
      'when HR user Lan lists the %s requests, then she can decide only that of An',
      async (kind) => {
        const response = await get(people.lan.actor, DECIDE_PATH[kind]).expect(200);

        const rows = readData<{ employeeId: string; canDecide: boolean }[]>(response);
        expect(new Map(rows.map((row) => [row.employeeId, row.canDecide]))).toEqual(
          new Map([
            [people.an.employeeId, true],
            [people.mai.employeeId, false],
            [people.hung.employeeId, false],
          ]),
        );
      },
    );
  });
});

describe('AC-18.08 HR edits the data of Employees, a Manager that of Employees and HR users', () => {
  const EDITS: Readonly<Record<string, (by: Actor, employeeId: string) => Promise<number>>> = {
    profile: async (by, id) =>
      (await patch(by, `/employees/${id}`, { phone: '0900000001' })).status,
    shift: async (by, id) =>
      (
        await post(by, `/employees/${id}/shift-assignments`, {
          shiftId,
          effectiveFrom: '2027-02-01',
        })
      ).status,
    documents: async (by, id) =>
      (
        await post(by, `/employees/${id}/document-uploads`, {
          fileName: 'cccd.pdf',
          contentType: 'application/pdf',
        })
      ).status,
    attendance: async (by, id) =>
      (
        await patch(by, `/attendance/days/${id}/2027-01-14`, {
          checkInAt: '2027-01-14T01:00:00.000Z',
          checkOutAt: '2027-01-14T10:00:00.000Z',
          note: 'Máy chấm công lỗi',
        })
      ).status,
  };

  const ALLOWED: readonly [Name, Name][] = [
    ['lan', 'an'],
    ['hung', 'an'],
    ['hung', 'mai'],
  ];
  const REFUSED: readonly [Name, Name][] = [
    ['lan', 'lan'],
    ['lan', 'mai'],
    ['lan', 'hung'],
    ['hung', 'hung'],
    ['hung', 'hoa'],
  ];
  const toCases = (pairs: readonly [Name, Name][]) =>
    Object.keys(EDITS).flatMap((data) => pairs.map(([by, of]) => ({ data, by, of })));

  describe('given Lan and Mai are HR users, Hùng and Hoa are Managers and An is an Employee', () => {
    it.each(toCases(ALLOWED))('when $by edits the $data of $of, then it is saved', async (row) => {
      const status = await EDITS[row.data](people[row.by].actor, people[row.of].employeeId);

      expect([200, 201]).toContain(status);
    });

    it.each(toCases(REFUSED))(
      'when $by edits the $data of $of, then it is refused',
      async (row) => {
        const status = await EDITS[row.data](people[row.by].actor, people[row.of].employeeId);

        expect(status).toBe(422);
      },
    );

    it.each<[Name, Name, boolean]>([
      ['lan', 'an', true],
      ['lan', 'mai', false],
      ['lan', 'hung', false],
      ['lan', 'lan', false],
      ['hung', 'an', true],
      ['hung', 'mai', true],
      ['hung', 'hoa', false],
      ['hung', 'hung', false],
    ])('when %s opens the profile of %s, then it can be edited: %s', async (by, of, canEdit) => {
      const response = await get(people[by].actor, `/employees/${people[of].employeeId}`);

      expect(readData<{ canEdit: boolean }>(response).canEdit).toBe(canEdit);
    });
  });
});

describe('AC-18.12 a Manager changes the leave of anyone, HR only that of Employees', () => {
  describe('given Lan and Mai are HR users, Hùng and Hoa are Managers and An is an Employee', () => {
    it.each<[Name, Name, number]>([
      ['lan', 'an', 200],
      ['lan', 'mai', 422],
      ['lan', 'hung', 422],
      ['lan', 'lan', 422],
      ['hung', 'an', 200],
      ['hung', 'mai', 200],
      ['hung', 'hoa', 200],
      ['hung', 'hung', 200],
    ])(
      'when %s enters the opening balance of %s, then the answer is %i',
      async (by, of, status) => {
        const path = `/leave/balances/${people[of].employeeId}/2027`;
        const before = await get(people[by].actor, path).expect(200);

        const response = await patch(people[by].actor, path, { openingDays: '7.5' });

        expect(response.status).toBe(status);
        expect(readData<{ openingBalanceEditable: boolean }>(before).openingBalanceEditable).toBe(
          status === 200,
        );
      },
    );
  });
});

describe('AC-18.13 HR cancels started leave of Employees, a Manager that of anyone', () => {
  describe('given approved leave on 2027-01-18 has started', () => {
    it.each<[Name, Name, number]>([
      ['lan', 'an', 200],
      ['lan', 'mai', 422],
      ['lan', 'lan', 422],
      ['hung', 'mai', 200],
      ['hung', 'hung', 200],
    ])('when %s cancels the leave of %s, then the answer is %i', async (by, of, status) => {
      const id = await sendRequest('leave', of);
      await post(people.hung.actor, `/leave/requests/${id}/approve`).expect(200);
      world.setNow('2027-01-19T09:00:00+07:00');

      const response = await post(people[by].actor, `/leave/requests/${id}/cancel`);

      expect(response.status).toBe(status);
    });
  });
});

describe('AC-18.09 HR sets Employees to resigned, a Manager anyone else', () => {
  describe('given Lan and Mai are HR users, Hùng and Hoa are Managers and An is an Employee', () => {
    it.each<[Name, Name]>([
      ['lan', 'an'],
      ['hung', 'an'],
      ['hung', 'mai'],
      ['hung', 'hoa'],
    ])('when %s sets %s to resigned, then the account is closed', async (by, of) => {
      const response = await resign(by, of).expect(200);

      expect(readData(response)).toMatchObject({
        status: 'RESIGNED',
        lastWorkingDay: '2027-03-31',
        account: { status: 'CLOSED' },
      });
      expect(world.directory.findByEmail(`${of}@emmaworks.store`)?.enabled).toBe(false);
    });

    it.each<[Name, Name]>([
      ['lan', 'mai'],
      ['lan', 'hung'],
      ['lan', 'lan'],
      ['hung', 'hung'],
    ])('when %s sets %s to resigned, then it is refused', async (by, of) => {
      await resign(by, of).expect(422);

      expect(world.directory.findByEmail(`${of}@emmaworks.store`)?.enabled).toBe(true);
    });

    it.each<[Name, Name, boolean]>([
      ['lan', 'an', true],
      ['lan', 'mai', false],
      ['hung', 'mai', true],
      ['hung', 'hoa', true],
      ['hung', 'hung', false],
    ])('when %s opens %s, then resignation is offered: %s', async (by, of, canResign) => {
      const response = await get(people[by].actor, `/employees/${people[of].employeeId}`);

      expect(readData<{ canResign: boolean }>(response).canResign).toBe(canResign);
    });
  });
});

describe('AC-18.14 a new request is emailed to the users who can approve it, not to the sender', () => {
  describe('given Lan and Mai are HR users and Hùng and Hoa are Managers', () => {
    it.each<[RequestKind, Name, Name[]]>([
      ['leave', 'an', ['hoa', 'hung', 'lan', 'mai']],
      ['leave', 'mai', ['hoa', 'hung']],
      ['leave', 'hung', ['hoa']],
      ['profile change', 'an', ['hoa', 'hung', 'lan', 'mai']],
      ['profile change', 'mai', ['hoa', 'hung']],
      ['profile change', 'hung', ['hoa']],
    ])('when a %s request of %s is sent, then %j get an email', async (kind, sender, names) => {
      await sendRequest(kind, sender);

      expect(world.mail.sent.map(({ to }) => to).sort()).toEqual(
        names.map((name) => `${name}@emmaworks.store`),
      );
    });
  });
});
