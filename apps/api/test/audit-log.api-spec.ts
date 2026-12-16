import { type Actor, TestWorld, readData } from './support/world';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('audit log', () => {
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

  it('AC-3.08 records changes with who and when; Admin sees profile fields but not their values', async () => {
    const departmentId = await world.addDepartment('Kỹ thuật');
    const oldPosition = await world.addPosition('Lập trình viên');
    const newPosition = await world.addPosition('Trưởng nhóm');
    const employeeId = await world.addEmployee(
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
      .patch(`/departments/${departmentId}`)
      .set('Authorization', admin.token)
      .send({ name: 'Công nghệ' })
      .expect(200);

    const response = await world
      .http()
      .get('/audit-log')
      .set('Authorization', admin.token)
      .expect(200);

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
    const stored = await world.prisma.auditLogEntry.findFirstOrThrow({
      where: { entityType: 'EMPLOYEE' },
    });
    expect(stored.changes).toEqual([{ field: 'positionId', old: oldPosition, new: newPosition }]);
  });

  it('AC-3.08 Admin filters by date and by user', async () => {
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
    // An entry from 05/03/2027, 08:00 in Asia/Ho_Chi_Minh.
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

    const byAdmin = await world
      .http()
      .get(`/audit-log?actorAccountId=${admin.accountId}`)
      .set('Authorization', admin.token)
      .expect(200);
    expect(readData(byAdmin)).toHaveLength(1);
    expect(readData<unknown[]>(byAdmin)[0]).toMatchObject({
      entityType: 'USER_ACCOUNT',
      action: 'CREATE',
    });
    expect(readData<{ changes: unknown }[]>(byAdmin)[0].changes).toEqual(
      expect.arrayContaining([{ field: 'email', old: null, new: 'an@emmaworks.store' }]),
    );

    const byDay = await world
      .http()
      .get('/audit-log?from=2027-03-05&to=2027-03-05')
      .set('Authorization', admin.token)
      .expect(200);
    expect(readData(byDay)).toHaveLength(1);
    expect(readData<{ createdAt: unknown }[]>(byDay)[0].createdAt).toBe('2027-03-05T01:00:00.000Z');
  });

  it('only Admin views the audit log', async () => {
    await world.http().get('/audit-log').set('Authorization', hr.token).expect(403);
  });
});
