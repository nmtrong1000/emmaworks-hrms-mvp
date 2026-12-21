import { type Actor, TestWorld, readData, readError, readMeta } from './support/world';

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

function postDepartment(actor: Actor, name: string) {
  return world
    .http()
    .post('/administration/departments')
    .set('Authorization', actor.token)
    .send({ name });
}

function deleteDepartment(id: string) {
  return world.http().delete(`/administration/departments/${id}`).set('Authorization', admin.token);
}

describe('AC-3.01 Admin manages departments', () => {
  describe('given no department exists', () => {
    it('when Admin adds “  Kế toán ”, then it is saved without the spaces', async () => {
      const response = await postDepartment(admin, '  Kế toán ').expect(201);

      expect(readData(response)).toEqual({
        id: expect.any(String),
        name: 'Kế toán',
        employeeCount: 0,
      });
    });

    it('when HR adds one, then it is forbidden', async () => {
      await postDepartment(hr, 'X').expect(403);
    });

    it('when an employee lists them, then it is forbidden', async () => {
      const employee = await world.addActor('an@emmaworks.store', 'EMPLOYEE');

      await world
        .http()
        .get('/administration/departments')
        .set('Authorization', employee.token)
        .expect(403);
    });
  });

  describe('given “Kế toán” exists', () => {
    let id: string;

    beforeEach(async () => {
      id = readData<{ id: string }>(await postDepartment(admin, 'Kế toán').expect(201)).id;
    });

    it('when Admin renames it to “Tài chính”, then HR sees the new name', async () => {
      await world
        .http()
        .patch(`/administration/departments/${id}`)
        .set('Authorization', admin.token)
        .send({ name: 'Tài chính' })
        .expect(200);
      const response = await world
        .http()
        .get('/administration/departments')
        .set('Authorization', hr.token)
        .expect(200);

      expect(readData(response)).toEqual([{ id, name: 'Tài chính', employeeCount: 0 }]);
      expect(readMeta(response).pagination).toEqual({ page: 1, pageSize: 20, total: 1 });
    });

    it('when Admin adds another with the same name, then it is refused', async () => {
      const response = await postDepartment(admin, 'Kế toán').expect(409);

      expect(readError(response).code).toBe('CONFLICT');
    });

    it('when Admin deletes it while nobody belongs to it, then it is deleted', async () => {
      await deleteDepartment(id).expect(204);

      expect(await world.prisma.department.count()).toBe(0);
    });
  });

  describe('given An belongs to “Kỹ thuật”', () => {
    let departmentId: string;
    let positionId: string;

    beforeEach(async () => {
      departmentId = await world.addDepartment('Kỹ thuật');
      positionId = await world.addPosition('Lập trình viên');
      await world.addEmployee(
        { code: 'NV001', fullName: 'Nguyễn Văn An', workEmail: 'an@emmaworks.store' },
        { departmentId, positionId },
      );
    });

    it('when Admin deletes it, then it is refused', async () => {
      const response = await deleteDepartment(departmentId).expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_DEPARTMENT_IN_USE');
    });
  });
});
