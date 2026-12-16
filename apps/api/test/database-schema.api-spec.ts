import { TestWorld } from './support/world';

describe('database schema', () => {
  const world = new TestWorld();

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  describe('given the migrated test database', () => {
    it('when the tables of the public schema are listed, then there are none, as the Supabase Data API exposes that schema', async () => {
      const tables = await world.prisma.$queryRaw<{ name: string }[]>`
      select table_name as name from information_schema.tables where table_schema = 'public'`;

      expect(tables).toEqual([]);
    });
  });
});
