import { type Actor, TestWorld, readData, readError } from './support/world';

interface AllowanceType {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
}

const PATH = '/contracts/allowance-types';
const UNKNOWN_ID = '00000000-0000-4000-8000-000000000001';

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

function post(path: string, actor: Actor, body: object = {}) {
  return world.http().post(path).set('Authorization', actor.token).send(body);
}

function rename(id: string, name: string) {
  return world.http().patch(`${PATH}/${id}`).set('Authorization', admin.token).send({ name });
}

async function list(query = ''): Promise<AllowanceType[]> {
  const response = await world.http().get(`${PATH}${query}`).set('Authorization', hr.token);
  return readData<AllowanceType[]>(response);
}

describe('AC-14.02 Admin manages allowance types', () => {
  describe('given no allowance type exists', () => {
    it('when Admin adds “  Ăn trưa ”, then it is saved active and without the spaces', async () => {
      const response = await post(PATH, admin, { name: '  Ăn trưa ' }).expect(201);

      expect(readData(response)).toEqual({
        id: expect.any(String),
        name: 'Ăn trưa',
        active: true,
      });
    });

    it.each(['', '   ', 'x'.repeat(101)])(
      'when Admin adds the name “%s”, then it is refused',
      async (name) => {
        const response = await post(PATH, admin, { name }).expect(400);

        expect(readError(response).details[0].field).toBe('name');
      },
    );

    it('when Admin adds “Ăn trưa”, then the audit log records it', async () => {
      await post(PATH, admin, { name: 'Ăn trưa' }).expect(201);

      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([
        {
          actorAccountId: admin.accountId,
          action: 'CREATE',
          entityType: 'ALLOWANCE_TYPE',
          changes: [
            { field: 'name', old: null, new: 'Ăn trưa' },
            { field: 'active', old: null, new: true },
          ],
        },
      ]);
    });

    it('when Admin renames one that does not exist, then it is not found', async () => {
      await rename(UNKNOWN_ID, 'X').expect(404);
    });

    it('when Admin deactivates one that does not exist, then it is not found', async () => {
      await post(`${PATH}/${UNKNOWN_ID}/deactivate`, admin).expect(404);
    });
  });

  describe('given “Ăn trưa” and “Xăng xe” are active', () => {
    let fuelId: string;

    beforeEach(async () => {
      await world.prisma.allowanceType.create({ data: { name: 'Ăn trưa' } });
      fuelId = (await world.prisma.allowanceType.create({ data: { name: 'Xăng xe' } })).id;
    });

    it('when HR lists them, then both are there by name', async () => {
      expect((await list()).map(({ name }) => name)).toEqual(['Ăn trưa', 'Xăng xe']);
    });

    it('when HR searches “xang”, then only “Xăng xe” is found', async () => {
      expect((await list('?q=xang')).map(({ name }) => name)).toEqual(['Xăng xe']);
    });

    it('when Admin adds “Ăn trưa” again, then it is a conflict', async () => {
      await post(PATH, admin, { name: 'Ăn trưa' }).expect(409);
    });

    it('when Admin renames “Xăng xe” to “Đi lại”, then it has the new name', async () => {
      const response = await rename(fuelId, 'Đi lại').expect(200);

      expect(readData(response)).toEqual({ id: fuelId, name: 'Đi lại', active: true });
    });

    it('when Admin renames “Xăng xe” to “Ăn trưa”, then it is a conflict', async () => {
      await rename(fuelId, 'Ăn trưa').expect(409);
    });

    it('when Admin deactivates “Xăng xe”, then it is inactive', async () => {
      const response = await post(`${PATH}/${fuelId}/deactivate`, admin).expect(200);

      expect(readData(response)).toEqual({ id: fuelId, name: 'Xăng xe', active: false });
    });

    it('when Admin deactivates “Xăng xe”, then the audit log records it', async () => {
      await post(`${PATH}/${fuelId}/deactivate`, admin).expect(200);

      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([
        {
          action: 'UPDATE',
          entityId: fuelId,
          changes: [{ field: 'active', old: true, new: false }],
        },
      ]);
    });
  });

  describe('given “Xăng xe” is inactive', () => {
    let fuelId: string;

    beforeEach(async () => {
      const data = { name: 'Xăng xe', active: false };
      fuelId = (await world.prisma.allowanceType.create({ data })).id;
    });

    it('when HR lists the active ones, then it is not offered', async () => {
      expect(await list('?active=true')).toEqual([]);
    });

    it('when Admin activates it, then it is active again', async () => {
      const response = await post(`${PATH}/${fuelId}/activate`, admin).expect(200);

      expect(readData(response)).toEqual({ id: fuelId, name: 'Xăng xe', active: true });
    });
  });
});
