import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('departments', () => {
  const world = new TestWorld();
  let hr: Actor;

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  beforeEach(async () => {
    await world.reset();
    hr = await world.addActor('hr@emmaworks.store', 'HR');
  });

  it('AC-3.01 HR adds, renames and lists departments', async () => {
    const created = await world
      .http()
      .post('/departments')
      .set('Authorization', hr.token)
      .send({ name: '  Kế toán ' })
      .expect(201);
    expect(readData(created)).toEqual({
      id: expect.any(String),
      name: 'Kế toán',
      employeeCount: 0,
    });

    await world
      .http()
      .patch(`/departments/${readData<{ id: string }>(created).id}`)
      .set('Authorization', hr.token)
      .send({ name: 'Tài chính' })
      .expect(200);

    const list = await world.http().get('/departments').set('Authorization', hr.token).expect(200);
    expect(readData(list)).toEqual([
      { id: readData<{ id: string }>(created).id, name: 'Tài chính', employeeCount: 0 },
    ]);
    expect(readMeta(list).pagination).toEqual({ page: 1, pageSize: 20, total: 1 });
  });

  it('AC-3.01 refuses a second department with the same name', async () => {
    await world
      .http()
      .post('/departments')
      .set('Authorization', hr.token)
      .send({ name: 'Kế toán' })
      .expect(201);

    const response = await world
      .http()
      .post('/departments')
      .set('Authorization', hr.token)
      .send({ name: 'Kế toán' })
      .expect(409);
    expect(readError(response).code).toBe('CONFLICT');
  });

  it('AC-3.01 refuses to delete a department an employee belongs to, and deletes an empty one', async () => {
    const departmentId = await world.addDepartment('Kỹ thuật');
    const positionId = await world.addPosition('Lập trình viên');
    await world.addEmployee(
      { code: 'NV001', fullName: 'Nguyễn Văn An', workEmail: 'an@emmaworks.store' },
      { departmentId, positionId },
    );
    const empty = await world.addDepartment('Kế toán');

    const refused = await world
      .http()
      .delete(`/departments/${departmentId}`)
      .set('Authorization', hr.token)
      .expect(422);
    expect(readError(refused).code).toBe('EMPLOYEES_DEPARTMENT_IN_USE');

    await world.http().delete(`/departments/${empty}`).set('Authorization', hr.token).expect(204);
    expect(await world.prisma.department.count()).toBe(1);
  });

  it.each(['ADMIN', 'EMPLOYEE'] as const)('BRD 4.5 refuses %s', async (role) => {
    const other = await world.addActor('other@emmaworks.store', role);

    await world.http().get('/departments').set('Authorization', other.token).expect(403);
    await world
      .http()
      .post('/departments')
      .set('Authorization', other.token)
      .send({ name: 'X' })
      .expect(403);
  });
});
