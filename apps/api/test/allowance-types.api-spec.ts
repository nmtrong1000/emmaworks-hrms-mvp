import { type Actor, TestWorld, readData, readError } from './support/world';

interface AllowanceType {
  readonly id: string;
  readonly name: string;
  readonly active: boolean;
  readonly taxable: boolean;
  readonly taxFreeLimit: string | null;
  readonly inInsuranceSalary: boolean;
}

const DEFAULT_MARKS = { taxable: true, taxFreeLimit: null, inInsuranceSalary: false };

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
  return world
    .http()
    .patch(`${PATH}/${id}`)
    .set('Authorization', admin.token)
    .send({ name, ...DEFAULT_MARKS });
}

async function list(query = ''): Promise<AllowanceType[]> {
  const response = await world.http().get(`${PATH}${query}`).set('Authorization', hr.token);
  return readData<AllowanceType[]>(response);
}

describe('AC-14.02 Admin manages allowance types', () => {
  describe('given no allowance type exists', () => {
    it('when Admin adds “  Ăn trưa ”, then it is saved active and without the spaces', async () => {
      const response = await post(PATH, admin, { name: '  Ăn trưa ', ...DEFAULT_MARKS }).expect(
        201,
      );

      expect(readData(response)).toEqual({
        id: expect.any(String),
        name: 'Ăn trưa',
        active: true,
        ...DEFAULT_MARKS,
      });
    });

    it.each(['', '   ', 'x'.repeat(101)])(
      'when Admin adds the name “%s”, then it is refused',
      async (name) => {
        const response = await post(PATH, admin, { name, ...DEFAULT_MARKS }).expect(400);

        expect(readError(response).details[0].field).toBe('name');
      },
    );

    it('when Admin adds “Ăn trưa”, then the audit log records it', async () => {
      await post(PATH, admin, { name: 'Ăn trưa', ...DEFAULT_MARKS }).expect(201);

      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([
        {
          actorAccountId: admin.accountId,
          action: 'CREATE',
          entityType: 'ALLOWANCE_TYPE',
          changes: [
            { field: 'name', old: null, new: 'Ăn trưa' },
            { field: 'active', old: null, new: true },
            { field: 'taxable', old: null, new: true },
            { field: 'inInsuranceSalary', old: null, new: false },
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
      await post(PATH, admin, { name: 'Ăn trưa', ...DEFAULT_MARKS }).expect(409);
    });

    it('when Admin renames “Xăng xe” to “Đi lại”, then it has the new name', async () => {
      const response = await rename(fuelId, 'Đi lại').expect(200);

      expect(readData(response)).toEqual({
        id: fuelId,
        name: 'Đi lại',
        active: true,
        ...DEFAULT_MARKS,
      });
    });

    it('when Admin renames “Xăng xe” to “Ăn trưa”, then it is a conflict', async () => {
      await rename(fuelId, 'Ăn trưa').expect(409);
    });

    it('when Admin deactivates “Xăng xe”, then it is inactive', async () => {
      const response = await post(`${PATH}/${fuelId}/deactivate`, admin).expect(200);

      expect(readData(response)).toEqual({
        id: fuelId,
        name: 'Xăng xe',
        active: false,
        ...DEFAULT_MARKS,
      });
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

      expect(readData(response)).toEqual({
        id: fuelId,
        name: 'Xăng xe',
        active: true,
        ...DEFAULT_MARKS,
      });
    });
  });
});

describe('AC-16.04 Admin marks each allowance type for tax and insurance', () => {
  const LUNCH = {
    name: 'Ăn trưa',
    taxable: false,
    taxFreeLimit: '730000',
    inInsuranceSalary: false,
  };

  describe('given no allowance type exists', () => {
    it('when Admin adds “Ăn trưa” as tax-free up to 730,000, then HR sees the marks', async () => {
      await post(PATH, admin, LUNCH).expect(201);

      expect(await list()).toMatchObject([LUNCH]);
    });

    it('when Admin sets a tax-free limit on a taxable type, then it is refused', async () => {
      const response = await post(PATH, admin, { ...LUNCH, taxable: true }).expect(400);

      expect(readError(response).details[0].field).toBe('taxFreeLimit');
    });

    it.each(['0', '-1', '1.5', 'x'])(
      'when Admin sets the tax-free limit “%s”, then it is refused',
      async (taxFreeLimit) => {
        await post(PATH, admin, { ...LUNCH, taxFreeLimit }).expect(400);
      },
    );
  });

  describe('given “Trách nhiệm” is taxable and not in the insurance salary', () => {
    let id: string;

    beforeEach(async () => {
      id = (await world.prisma.allowanceType.create({ data: { name: 'Trách nhiệm' } })).id;
    });

    it('when Admin marks it as part of the insurance salary, then the audit log records only that', async () => {
      const body = { name: 'Trách nhiệm', ...DEFAULT_MARKS, inInsuranceSalary: true };
      const response = await world
        .http()
        .patch(`${PATH}/${id}`)
        .set('Authorization', admin.token)
        .send(body)
        .expect(200);

      expect(readData(response)).toEqual({ id, active: true, ...body });
      expect(await world.prisma.auditLogEntry.findMany()).toMatchObject([
        { changes: [{ field: 'inInsuranceSalary', old: false, new: true }] },
      ]);
    });

    it('when HR changes the marks, then it is forbidden', async () => {
      await world
        .http()
        .patch(`${PATH}/${id}`)
        .set('Authorization', hr.token)
        .send({ name: 'Trách nhiệm', ...DEFAULT_MARKS })
        .expect(403);
    });
  });
});
