import { Test } from '@nestjs/testing';
import { PrismaService } from '@api/common/database/prisma.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailService } from '@api/common/mail/mail.service';
import { CheckoutReminderJob } from './checkout-reminder.job';

const AN = '00000000-0000-4000-8000-000000000001';
const BINH = '00000000-0000-4000-8000-000000000002';
const CHI = '00000000-0000-4000-8000-000000000003';

describe('checkout reminder job', () => {
  const attendanceRecord = { findMany: jest.fn(), update: jest.fn() };
  const userAccount = { findMany: jest.fn() };
  const mail = { sendMissingCheckoutReminder: jest.fn() };
  const logger = { writeLogEntry: jest.fn() };
  const now = new Date('2027-03-10T13:00:00.000Z');
  let job: CheckoutReminderJob;

  beforeEach(async () => {
    jest.resetAllMocks();
    const module = await Test.createTestingModule({
      providers: [
        CheckoutReminderJob,
        { provide: PrismaService, useValue: { attendanceRecord, userAccount } },
        { provide: MailService, useValue: mail },
        { provide: JsonLogger, useValue: logger },
      ],
    }).compile();
    job = module.get(CheckoutReminderJob);
  });

  it('AC-6.07 reminds today’s open days with an active account, in its language, once', async () => {
    attendanceRecord.findMany.mockResolvedValue([
      { id: 'record-an', employeeId: AN, employee: { fullName: 'An' } },
      { id: 'record-binh', employeeId: BINH, employee: { fullName: 'Bình' } },
    ]);
    // Bình has no active account: their account was deactivated.
    userAccount.findMany.mockResolvedValue([
      { id: 'account-an', employeeId: AN, email: 'an@example.test', language: 'EN' },
    ]);

    expect(await job.run(now)).toEqual({ sent: 1, failed: 0 });

    expect(attendanceRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          workDate: new Date('2027-03-10T00:00:00.000Z'),
          checkOutAt: null,
          checkoutReminderSentAt: null,
        },
      }),
    );
    expect(mail.sendMissingCheckoutReminder).toHaveBeenCalledTimes(1);
    expect(mail.sendMissingCheckoutReminder).toHaveBeenCalledWith({
      to: 'an@example.test',
      language: 'EN',
      employeeName: 'An',
      workDate: '2027-03-10',
    });
    expect(attendanceRecord.update).toHaveBeenCalledWith({
      where: { id: 'record-an' },
      data: { checkoutReminderSentAt: now },
    });
  });

  it('keeps sending after an email fails, then fails the run so the scheduler retries it', async () => {
    attendanceRecord.findMany.mockResolvedValue([
      { id: 'record-an', employeeId: AN, employee: { fullName: 'An' } },
      { id: 'record-chi', employeeId: CHI, employee: { fullName: 'Chi' } },
    ]);
    userAccount.findMany.mockResolvedValue([
      { id: 'account-an', employeeId: AN, email: 'an@example.test', language: 'VI' },
      { id: 'account-chi', employeeId: CHI, email: 'chi@example.test', language: 'VI' },
    ]);
    mail.sendMissingCheckoutReminder.mockRejectedValueOnce(new Error('SES throttled'));

    await expect(job.run(now)).rejects.toThrow('1 checkout reminders could not be sent');

    expect(attendanceRecord.update).toHaveBeenCalledTimes(1);
    expect(attendanceRecord.update).toHaveBeenCalledWith({
      where: { id: 'record-chi' },
      data: { checkoutReminderSentAt: now },
    });
    expect(logger.writeLogEntry).toHaveBeenCalledWith(
      'error',
      expect.objectContaining({
        event: 'job.checkout-reminder.failed',
        fields: { accountId: 'account-an', errorName: 'Error' },
      }),
    );
  });
});
