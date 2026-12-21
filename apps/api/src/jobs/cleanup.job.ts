import { Injectable } from '@nestjs/common';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { getStartOfDay, getToday, subtractYears } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { EmployeesService } from '@api/modules/employees/employees.service';
import { LeaveRequestService } from '@api/modules/leave/leave-request.service';
import { EmployeesQueries } from '@api/modules/employees/employees.queries';

export const AUDIT_LOG_RETENTION_YEARS = 2;

@Injectable()
export class CleanupJob {
  constructor(
    private readonly employees: EmployeesService,
    private readonly leaveRequests: LeaveRequestService,
    private readonly auditLog: AuditLogService,
    private readonly logger: JsonLogger,
    private readonly employeesQueries: EmployeesQueries,
  ) {}

  async run(
    now: Date = new Date(),
  ): Promise<{ employees: number; auditLogEntries: number; leaveRequests: number }> {
    const today = getToday(now);
    this.logger.writeLogEntry('info', {
      module: 'job:cleanup',
      event: 'job.cleanup.started',
      message: 'Clean-up started',
      fields: { today },
    });
    const leaveRequests = await this.leaveRequests.cancelAllAfterResignation();
    // Files first: if this fails, the rows stay and the next run tries again.
    await this.leaveRequests.deleteAttachmentFilesOf(
      await this.employeesQueries.listExpiredEmployeeIds(today),
    );
    const employees = await this.employees.deleteExpiredEmployees(today);
    const auditLogEntries = await this.auditLog.deleteOlderThan(
      getStartOfDay(subtractYears(today, AUDIT_LOG_RETENTION_YEARS)),
    );
    this.logger.writeLogEntry('info', {
      module: 'job:cleanup',
      event: 'job.cleanup.finished',
      message: 'Clean-up finished',
      fields: { employees, auditLogEntries, leaveRequests },
    });
    return { employees, auditLogEntries, leaveRequests };
  }
}
