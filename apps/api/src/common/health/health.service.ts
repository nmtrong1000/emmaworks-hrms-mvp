import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { DatabaseHealthDto, HealthDto, HealthStatus } from './health.dto';

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: JsonLogger,
  ) {}

  async check(): Promise<HealthDto> {
    return { status: HealthStatus.UP, database: await this.checkDatabase() };
  }

  private async checkDatabase(): Promise<DatabaseHealthDto> {
    try {
      const rows = await this.prisma.$queryRaw<{ now: Date }[]>`SELECT now() AS now`;
      const now = rows[0]?.now;
      if (!(now instanceof Date)) {
        throw new Error('The database returned no time');
      }
      return { status: HealthStatus.UP, serverTime: now.toISOString() };
    } catch (error) {
      this.logger.writeLogEntry('error', {
        module: 'health',
        event: 'health.database_unreachable',
        message: 'The database health check failed',
        error,
      });
      return { status: HealthStatus.DOWN, serverTime: null };
    }
  }
}
