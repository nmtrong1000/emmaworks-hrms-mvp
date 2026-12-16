import { Injectable } from '@nestjs/common';
import { getToday } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { EntitlementService } from '@api/modules/leave/entitlement.service';

@Injectable()
export class LeaveYearlyJob {
  constructor(
    private readonly entitlements: EntitlementService,
    private readonly logger: JsonLogger,
  ) {}

  async run(now: Date = new Date()): Promise<{ granted: number; notCalculated: number }> {
    const year = Number(getToday(now).slice(0, 4));
    this.log('started', 'Annual leave grant started', { year });
    const result = await this.entitlements.grantYear(year);
    this.log('finished', 'Annual leave grant finished', { year, ...result });
    return result;
  }

  private log(step: string, message: string, fields: Readonly<Record<string, number>>): void {
    this.logger.writeLogEntry('info', {
      module: 'job:leave-yearly',
      event: `job.leave_yearly.${step}`,
      message,
      fields,
    });
  }
}
