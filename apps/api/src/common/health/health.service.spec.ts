import { PrismaService } from '@api/common/database/prisma.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { HealthService } from './health.service';

describe('HealthService', () => {
  let queryRaw: jest.Mock;
  let lines: string[];
  let service: HealthService;

  beforeEach(() => {
    queryRaw = jest.fn();
    lines = [];
    const prisma = { $queryRaw: queryRaw } as unknown as PrismaService;
    service = new HealthService(prisma, new JsonLogger('debug', (line) => lines.push(line)));
  });

  describe('given the service asks the database for its time', () => {
    it('when the database returns its time, then it is up with that time', async () => {
      queryRaw.mockResolvedValue([{ now: new Date('2026-12-01T03:04:05.000Z') }]);

      const health = await service.check();

      expect(health).toEqual({
        status: 'UP',
        database: { status: 'UP', serverTime: '2026-12-01T03:04:05.000Z' },
      });
    });

    it('when the query fails, then the database is down and an error is logged', async () => {
      queryRaw.mockRejectedValue(new Error('refused'));

      const health = await service.check();

      expect(health).toEqual({ status: 'UP', database: { status: 'DOWN', serverTime: null } });
      expect(lines.map((line) => JSON.parse(line) as unknown)).toEqual([
        expect.objectContaining({
          level: 'error',
          module: 'health',
          event: 'health.database_unreachable',
          errorMessage: 'refused',
        }),
      ]);
    });

    it('when the database returns no time, then it is down', async () => {
      queryRaw.mockResolvedValue([]);

      const health = await service.check();

      expect(health).toMatchObject({ database: { status: 'DOWN' } });
    });
  });
});
