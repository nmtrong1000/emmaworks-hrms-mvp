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

function postPosition(actor: Actor, name: string) {
  return world
    .http()
    .post('/administration/positions')
    .set('Authorization', actor.token)
    .send({ name });
}

function deletePosition(id: string) {
  return world.http().delete(`/administration/positions/${id}`).set('Authorization', admin.token);
}

describe('AC-3.01 Admin manages positions', () => {
  describe('given no position exists', () => {
    it('when Admin adds “  Kế toán viên ”, then it is saved without the spaces', async () => {
      const response = await postPosition(admin, '  Kế toán viên ').expect(201);

      expect(readData(response)).toEqual({
        id: expect.any(String),
        name: 'Kế toán viên',
        employeeCount: 0,
      });
    });

    it('when HR adds one, then it is forbidden', async () => {
      await postPosition(hr, 'X').expect(403);
    });

    it('when an employee lists them, then it is forbidden', async () => {
      const employee = await world.addActor('an@emmaworks.store', 'EMPLOYEE');

      await world
        .http()
        .get('/administration/positions')
        .set('Authorization', employee.token)
        .expect(403);
    });
  });

  describe('given “Kế toán viên” exists', () => {
    let id: string;

    beforeEach(async () => {
      id = readData<{ id: string }>(await postPosition(admin, 'Kế toán viên').expect(201)).id;
    });

    it('when Admin renames it to “Kế toán trưởng”, then HR sees the new name', async () => {
      await world
        .http()
        .patch(`/administration/positions/${id}`)
        .set('Authorization', admin.token)
        .send({ name: 'Kế toán trưởng' })
        .expect(200);
      const response = await world
        .http()
        .get('/administration/positions')
        .set('Authorization', hr.token)
        .expect(200);

      expect(readData(response)).toEqual([{ id, name: 'Kế toán trưởng', employeeCount: 0 }]);
      expect(readMeta(response).pagination).toEqual({ page: 1, pageSize: 20, total: 1 });
    });

    it('when Admin adds another with the same name, then it is refused', async () => {
      const response = await postPosition(admin, 'Kế toán viên').expect(409);

      expect(readError(response).code).toBe('CONFLICT');
    });

    it('when Admin deletes it while nobody holds it, then it is deleted', async () => {
      await deletePosition(id).expect(204);

      expect(await world.prisma.position.count()).toBe(0);
    });
  });

  describe('given An holds “Lập trình viên”', () => {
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
      const response = await deletePosition(positionId).expect(422);

      expect(readError(response).code).toBe('ADMINISTRATION_POSITION_IN_USE');
    });
  });
});
