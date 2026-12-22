import { TestWorld } from './support/world';

const world = new TestWorld();

beforeAll(() => world.start());
afterAll(() => world.stop());
beforeEach(() => world.reset());

describe('transactions', () => {
  describe('given a transaction added the department Kế toán', () => {
    it('when a query runs before it ends, then it finds the department on the same connection', async () => {
      const found = await world.prisma.transaction(async () => {
        await world.addDepartment('Kế toán');
        return world.prisma.department.count();
      });

      expect(found).toBe(1);
    });

    it('when raw SQL runs before it ends, then it finds the department too', async () => {
      const rows = await world.prisma.transaction(async () => {
        await world.addDepartment('Kế toán');
        return world.prisma.$queryRaw<{ name: string }[]>`SELECT name FROM hrms.departments`;
      });

      expect(rows).toEqual([{ name: 'Kế toán' }]);
    });

    it('when it fails, then the department is gone', async () => {
      const failed = world.prisma.transaction(async () => {
        await world.addDepartment('Kế toán');
        throw new Error('stop');
      });

      await expect(failed).rejects.toThrow('stop');
      expect(await world.prisma.department.count()).toBe(0);
    });

    it('when a transaction inside it ends and it then fails, then both changes are gone', async () => {
      const failed = world.prisma.transaction(async () => {
        await world.addDepartment('Kế toán');
        await world.prisma.transaction(() => world.addDepartment('Kho vận'));
        throw new Error('stop');
      });

      await expect(failed).rejects.toThrow('stop');
      expect(await world.prisma.department.count()).toBe(0);
    });
  });

  describe('given two transactions run at the same time', () => {
    it('when one fails, then only the change of the other stays', async () => {
      const results = await Promise.allSettled([
        world.prisma.transaction(() => world.addDepartment('Kế toán')),
        world.prisma.transaction(async () => {
          await world.addDepartment('Kho vận');
          throw new Error('stop');
        }),
      ]);

      expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected']);
      const departments = await world.prisma.department.findMany();
      expect(departments.map(({ name }) => name)).toEqual(['Kế toán']);
    });
  });
});
