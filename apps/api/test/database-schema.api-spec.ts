import { TestWorld } from './support/world';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('database schema', () => {
  const world = new TestWorld();

  beforeAll(() => world.start());
  afterAll(() => world.stop());

  it('ADR 0014 keeps every table out of public, which the Supabase Data API exposes', async () => {
    const tables = await world.prisma.$queryRaw<{ name: string }[]>`
      select table_name as name from information_schema.tables where table_schema = 'public'`;
    expect(tables).toEqual([]);
  });
});
