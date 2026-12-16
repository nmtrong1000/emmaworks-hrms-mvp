import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('departments', () => {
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

  it('AC-3.01 Admin adds and renames departments; HR lists them', async () => {
    const created = await world
      .http()
      .post('/departments')
      .set('Authorization', admin.token)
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
      .set('Authorization', admin.token)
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
      .set('Authorization', admin.token)
      .send({ name: 'Kế toán' })
      .expect(201);

    const response = await world
      .http()
      .post('/departments')
      .set('Authorization', admin.token)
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
      .set('Authorization', admin.token)
      .expect(422);
    expect(readError(refused).code).toBe('EMPLOYEES_DEPARTMENT_IN_USE');

    await world
      .http()
      .delete(`/departments/${empty}`)
      .set('Authorization', admin.token)
      .expect(204);
    expect(await world.prisma.department.count()).toBe(1);
  });

  it('refuses changes from HR and any access from Employee', async () => {
    const employee = await world.addActor('an@emmaworks.store', 'EMPLOYEE');

    await world.http().get('/departments').set('Authorization', employee.token).expect(403);
    await world
      .http()
      .post('/departments')
      .set('Authorization', hr.token)
      .send({ name: 'X' })
      .expect(403);
  });
});
