import { Injectable } from '@nestjs/common';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { getStartOfDay, getToday, subtractYears } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { EmployeesService } from '@api/modules/employees/employees.service';

/** Years an audit log entry is kept (BRD 5.6, NFR-19). */
export const AUDIT_LOG_RETENTION_YEARS = 2;

/**
 * Daily data clean-up (BRD 5.6): resigned employees, with their document files, 5 years after the
 * last working day, and audit log entries after 2 years. Day boundaries are in Asia/Ho_Chi_Minh;
 * running it twice on the same day gives the same result.
 */
@Injectable()
export class CleanupJob {
  constructor(
    private readonly employees: EmployeesService,
    private readonly auditLog: AuditLogService,
    private readonly logger: JsonLogger,
  ) {}

  async run(now: Date = new Date()): Promise<{ employees: number; auditLogEntries: number }> {
    const today = getToday(now);
    this.logger.writeLogEntry('info', {
      module: 'job:cleanup',
      event: 'job.cleanup.started',
      message: 'Clean-up started',
      fields: { today },
    });
    const employees = await this.employees.deleteExpiredEmployees(today);
    const auditLogEntries = await this.auditLog.deleteOlderThan(
      getStartOfDay(subtractYears(today, AUDIT_LOG_RETENTION_YEARS)),
    );
    this.logger.writeLogEntry('info', {
      module: 'job:cleanup',
      event: 'job.cleanup.finished',
      message: 'Clean-up finished',
      fields: { employees, auditLogEntries },
    });
    return { employees, auditLogEntries };
  }
}
