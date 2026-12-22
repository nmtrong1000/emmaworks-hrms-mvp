import { Injectable } from '@nestjs/common';
import { getToday } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { AdministrationService } from '@api/modules/administration/administration.service';
import { WorkingCalendarQueries } from '@api/modules/administration/working-calendar.queries';

/** An approver is emailed once a day, so a retried run does not send it again. */
@Injectable()
export class ApprovalReminderJob {
  constructor(
    private readonly administrationQueries: AdministrationQueries,
    private readonly administration: AdministrationService,
    private readonly workingCalendarQueries: WorkingCalendarQueries,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
  ) {}

  async run(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
    const today = getToday(now);
    this.log('started', { today });
    const approvers = (await this.workingCalendarQueries.isWorkingDay(today))
      ? await this.administrationQueries.listApproversToRemind(today)
      : [];
    let sent = 0;
    let failed = 0;
    for (const { accountId, email, language, pending } of approvers) {
      try {
        await this.mail.sendPendingApprovals({ to: email, language, pending });
        await this.administration.markApprovalReminderSent(accountId, today);
        sent += 1;
      } catch (error) {
        failed += 1;
        this.logger.writeLogEntry('error', {
          module: 'job:approval-reminder',
          event: 'job.approval-reminder.failed',
          message: 'An approval reminder could not be sent',
          fields: { accountId, errorName: error instanceof Error ? error.name : 'UnknownError' },
        });
      }
    }
    this.log('finished', { today, sent, failed });
    // A failed run is retried by EventBridge Scheduler; the approvers already emailed are skipped.
    if (failed > 0) throw new Error(`${failed} approval reminders could not be sent`);
    return { sent, failed };
  }

  private log(step: 'started' | 'finished', fields: Record<string, string | number>): void {
    this.logger.writeLogEntry('info', {
      module: 'job:approval-reminder',
      event: `job.approval-reminder.${step}`,
      message: `Approval reminder ${step}`,
      fields,
    });
  }
}
