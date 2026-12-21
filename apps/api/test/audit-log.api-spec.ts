import { type Actor, TestWorld, readData } from './support/world';

interface Entry {
  entityType: string;
  action: string;
  createdAt: string;
  changes: unknown;
}

const world = new TestWorld();
let admin: Actor;
let hr: Actor;

beforeAll(() => world.start());
afterAll(() => world.stop());

beforeEach(async () => {
  await world.reset();
  admin = await world.addActor('owner@gmail.com', 'ADMIN');
  hr = await world.addActor('hr@emmaworks.store', 'HR');
});

function getAuditLog(query = '', actor = admin) {
  return world.http().get(`/administration/audit-log${query}`).set('Authorization', actor.token);
}

describe('AC-3.08 changes are recorded with who and when', () => {
  describe('given HR moved An to another position and Admin renamed his department', () => {
    let departmentId: string;
    let employeeId: string;
    let oldPosition: string;
    let newPosition: string;

    beforeEach(async () => {
      departmentId = await world.addDepartment('Kỹ thuật');
      oldPosition = await world.addPosition('Lập trình viên');
      newPosition = await world.addPosition('Trưởng nhóm');
      employeeId = await world.addEmployee(
        { code: 'NV001', fullName: 'Nguyễn Văn An', workEmail: 'an@emmaworks.store' },
        { departmentId, positionId: oldPosition },
      );
      await world
        .http()
        .patch(`/employees/${employeeId}`)
        .set('Authorization', hr.token)
        .send({ positionId: newPosition })
        .expect(200);
      await world
        .http()
        .patch(`/administration/departments/${departmentId}`)
        .set('Authorization', admin.token)
        .send({ name: 'Công nghệ' })
        .expect(200);
    });

    it('when Admin views the audit log, then both changes are listed, newest first, with who made them', async () => {
      const response = await getAuditLog().expect(200);

      expect(readData(response)).toEqual([
        {
          id: expect.any(String),
          createdAt: expect.any(String),
          actorAccountId: admin.accountId,
          actorEmail: 'owner@gmail.com',
          action: 'UPDATE',
          entityType: 'DEPARTMENT',
          entityId: departmentId,
          employeeId: null,
          changes: [{ field: 'name', old: 'Kỹ thuật', new: 'Công nghệ' }],
        },
        {
          id: expect.any(String),
          createdAt: expect.any(String),
          actorAccountId: hr.accountId,
          actorEmail: 'hr@emmaworks.store',
          action: 'UPDATE',
          entityType: 'EMPLOYEE',
          entityId: employeeId,
          employeeId,
          changes: [{ field: 'positionId', old: null, new: null }],
        },
      ]);
    });

    it('when the profile change is read from the database, then it keeps the values Admin does not see', async () => {
      const stored = await world.prisma.auditLogEntry.findFirstOrThrow({
        where: { entityType: 'EMPLOYEE' },
      });

      expect(stored.changes).toEqual([{ field: 'positionId', old: oldPosition, new: newPosition }]);
    });
  });

  describe('given HR renamed An, Admin invited him, and an entry from 08:00 on 2027-03-05', () => {
    beforeEach(async () => {
      const employeeId = await world.addEmployee({
        code: 'NV001',
        fullName: 'Nguyễn Văn An',
        workEmail: 'an@emmaworks.store',
      });
      await world
        .http()
        .patch(`/employees/${employeeId}`)
        .set('Authorization', hr.token)
        .send({ fullName: 'Nguyễn Văn Ân' })
        .expect(200);
      await world
        .http()
        .post(`/employees/${employeeId}/account`)
        .set('Authorization', admin.token)
        .send({ role: 'EMPLOYEE', language: 'VI' })
        .expect(201);
      await world.prisma.auditLogEntry.create({
        data: {
          actorAccountId: hr.accountId,
          action: 'UPDATE',
          entityType: 'EMPLOYEE',
          entityId: employeeId,
          employeeId,
          changes: [],
          createdAt: new Date('2027-03-05T01:00:00.000Z'),
        },
      });
    });

    it('when Admin filters by their own account, then only the invitation is listed', async () => {
      const response = await getAuditLog(`?actorAccountId=${admin.accountId}`).expect(200);

      const entries = readData<Entry[]>(response);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ entityType: 'USER_ACCOUNT', action: 'CREATE' });
      expect(entries[0].changes).toEqual(
        expect.arrayContaining([{ field: 'email', old: null, new: 'an@emmaworks.store' }]),
      );
    });

    it('when Admin filters by 2027-03-05, then only that day’s entry is listed', async () => {
      const response = await getAuditLog('?from=2027-03-05&to=2027-03-05').expect(200);

      const entries = readData<Entry[]>(response);
      expect(entries).toHaveLength(1);
      expect(entries[0].createdAt).toBe('2027-03-05T01:00:00.000Z');
    });
  });

  describe('given HR is logged in', () => {
    it('when HR views the audit log, then it is forbidden', async () => {
      await getAuditLog('', hr).expect(403);
    });
  });
});
