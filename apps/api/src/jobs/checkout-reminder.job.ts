import { Injectable } from '@nestjs/common';
import { getToday } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { AttendanceQueries } from '@api/modules/attendance/attendance.queries';
import { AttendanceService } from '@api/modules/attendance/attendance.service';

/** A day is reminded once, so a retried run does not send it again. */
@Injectable()
export class CheckoutReminderJob {
  constructor(
    private readonly attendanceQueries: AttendanceQueries,
    private readonly attendance: AttendanceService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
  ) {}

  async run(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
    const today = getToday(now);
    this.log('started', { today });
    const records = await this.attendanceQueries.listMissingCheckouts(today);
    const accountByEmployee = await this.administrationQueries.listContactsOfEmployees(
      records.map(({ employeeId }) => employeeId),
    );
    let sent = 0;
    let failed = 0;
    for (const record of records) {
      const account = accountByEmployee.get(record.employeeId);
      if (account === undefined) continue;
      try {
        await this.mail.sendMissingCheckoutReminder({
          to: account.email,
          language: account.language,
          employeeName: record.employeeName,
          workDate: today,
        });
        await this.attendance.markCheckoutReminderSent(record.id, now);
        sent += 1;
      } catch (error) {
        failed += 1;
        this.logger.writeLogEntry('error', {
          module: 'job:checkout-reminder',
          event: 'job.checkout-reminder.failed',
          message: 'A checkout reminder could not be sent',
          fields: {
            accountId: account.accountId,
            errorName: error instanceof Error ? error.name : 'UnknownError',
          },
        });
      }
    }
    this.log('finished', { today, sent, failed });
    // A failed run is retried by EventBridge Scheduler; the days already reminded are skipped.
    if (failed > 0) throw new Error(`${failed} checkout reminders could not be sent`);
    return { sent, failed };
  }

  private log(step: 'started' | 'finished', fields: Record<string, string | number>): void {
    this.logger.writeLogEntry('info', {
      module: 'job:checkout-reminder',
      event: `job.checkout-reminder.${step}`,
      message: `Checkout reminder ${step}`,
      fields,
    });
  }
}
