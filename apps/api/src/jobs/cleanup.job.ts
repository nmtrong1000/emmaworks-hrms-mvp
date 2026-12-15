import { Injectable } from '@nestjs/common';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { getStartOfDay, getToday, subtractYears } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { EmployeesService } from '@api/modules/employees/employees.service';
import { LeaveRequestService } from '@api/modules/leave/leave-request.service';

/** Years an audit log entry is kept (NFR-19). */
export const AUDIT_LOG_RETENTION_YEARS = 2;

/**
 * Daily data clean-up: resigned employees, with their document and leave files, 5 years after
 * the last working day, and audit log entries after 2 years. It also cancels leave requests
 * after a last working day that the resignation event missed. Day boundaries are in Asia/Ho_Chi_Minh;
 * running it twice on the same day gives the same result.
 */
@Injectable()
export class CleanupJob {
  constructor(
    private readonly employees: EmployeesService,
    private readonly leaveRequests: LeaveRequestService,
    private readonly auditLog: AuditLogService,
    private readonly logger: JsonLogger,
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
      await this.employees.listExpiredEmployeeIds(today),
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
