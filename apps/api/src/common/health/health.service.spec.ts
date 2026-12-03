import { PrismaService } from '@api/common/database/prisma.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { HealthService } from './health.service';

function createService(queryRaw: jest.Mock): { service: HealthService; lines: string[] } {
  const lines: string[] = [];
  const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
  const logger = new JsonLogger('debug', (line) => lines.push(line));
  return { service: new HealthService(prisma, logger), lines };
}

describe('HealthService', () => {
  it('reports the database as up with the time it returned', async () => {
    const { service } = createService(
      jest.fn().mockResolvedValue([{ now: new Date('2026-12-01T03:04:05.000Z') }]),
    );

    await expect(service.check()).resolves.toEqual({
      status: 'UP',
      database: { status: 'UP', serverTime: '2026-12-01T03:04:05.000Z' },
    });
  });

  it('reports the database as down and logs an error when the query fails', async () => {
    const { service, lines } = createService(jest.fn().mockRejectedValue(new Error('refused')));

    await expect(service.check()).resolves.toEqual({
      status: 'UP',
      database: { status: 'DOWN', serverTime: null },
    });
    expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
      expect.objectContaining({
        level: 'error',
        module: 'health',
        event: 'health.database_unreachable',
        errorMessage: 'refused',
      }),
    ]);
  });

  it('reports the database as down when it returns no time', async () => {
    const { service } = createService(jest.fn().mockResolvedValue([]));

    await expect(service.check()).resolves.toMatchObject({ database: { status: 'DOWN' } });
  });
});
