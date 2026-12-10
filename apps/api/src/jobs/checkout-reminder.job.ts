import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { getToday, parseDay } from '@api/common/datetime/date';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { AccountStatus } from '@api/generated/prisma/enums';

/**
 * Emails today's check-ins with no check-out (BRD 5.2), to employees with an active account, in
 * their language (NFR-23). A day is reminded once, so a retried run does not send it again.
 */
@Injectable()
export class CheckoutReminderJob {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly logger: JsonLogger,
  ) {}

  async run(now: Date = new Date()): Promise<{ sent: number; failed: number }> {
    const today = getToday(now);
    this.log('started', { today });
    const records = await this.prisma.attendanceRecord.findMany({
      where: { workDate: parseDay(today), checkOutAt: null, checkoutReminderSentAt: null },
      select: { id: true, employeeId: true, employee: { select: { fullName: true } } },
    });
    const accounts = await this.prisma.userAccount.findMany({
      where: {
        employeeId: { in: records.map(({ employeeId }) => employeeId) },
        status: AccountStatus.ACTIVE,
      },
      select: { id: true, employeeId: true, email: true, language: true },
    });
    const accountByEmployee = new Map(accounts.map((account) => [account.employeeId, account]));
    let sent = 0;
    let failed = 0;
    for (const record of records) {
      const account = accountByEmployee.get(record.employeeId);
      if (account === undefined) continue;
      try {
        await this.mail.sendMissingCheckoutReminder({
          to: account.email,
          language: account.language,
          employeeName: record.employee.fullName,
          workDate: today,
        });
        await this.prisma.attendanceRecord.update({
          where: { id: record.id },
          data: { checkoutReminderSentAt: now },
        });
        sent += 1;
      } catch (error) {
        failed += 1;
        this.logger.writeLogEntry('error', {
          module: 'job:checkout-reminder',
          event: 'job.checkout-reminder.failed',
          message: 'A checkout reminder could not be sent',
          fields: {
            accountId: account.id,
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
