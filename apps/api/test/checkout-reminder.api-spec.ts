import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService } from '@api/common/files/file.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailSender } from '@api/common/mail/mail.service';
import { CheckoutReminderJob } from '@api/jobs/checkout-reminder.job';
import { JobsModule } from '@api/jobs/jobs.module';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './support/fakes';
import { clearDatabase, setTestSettings } from './support/test-app';

const mail = new FakeMailSender();
const logLines: string[] = [];
let context: INestApplicationContext;
let prisma: PrismaService;

const EVENING_OF_MARCH_10 = new Date('2027-03-10T20:00:00+07:00');

beforeAll(async () => {
  setTestSettings();
  // The jobs are not given the column encryption key.
  delete process.env['COLUMN_KEY'];
  const moduleRef = await Test.createTestingModule({ imports: [JobsModule] })
    .overrideProvider(UserDirectory)
    .useValue(new FakeUserDirectory())
    .overrideProvider(MailSender)
    .useValue(mail)
    .overrideProvider(FileService)
    .useValue(new FakeFileService())
    .overrideProvider(JsonLogger)
    .useValue(new JsonLogger('info', (line) => logLines.push(line)))
    .compile();
  context = await moduleRef.init();
  prisma = context.get(PrismaService);
});

afterAll(() => context.close());

beforeEach(async () => {
  await clearDatabase(context);
  mail.reset();
  logLines.length = 0;
});

function runJob() {
  return context.get(CheckoutReminderJob).run(EVENING_OF_MARCH_10);
}

async function addEmployee(
  code: string,
  fullName: string,
  account: { language: 'VI' | 'EN'; status: 'ACTIVE' | 'DEACTIVATED' } | null,
): Promise<string> {
  const department = await prisma.department.create({ data: { name: `D-${code}` } });
  const position = await prisma.position.create({ data: { name: `P-${code}` } });
  const email = `${code.toLowerCase()}@emmaworks.store`;
  const employee = await prisma.employee.create({
    data: {
      code,
      fullName,
      workEmail: email,
      departmentId: department.id,
      positionId: position.id,
      startDate: new Date('2027-03-01T00:00:00.000Z'),
      contractType: 'PROBATION',
    },
  });
  if (account !== null) {
    await prisma.userAccount.create({
      data: {
        cognitoSub: `sub-${code}`,
        email,
        role: 'EMPLOYEE',
        employeeId: employee.id,
        ...account,
      },
    });
  }
  return employee.id;
}

async function addDay(employeeId: string, checkedOut: boolean): Promise<void> {
  await prisma.attendanceRecord.create({
    data: {
      employeeId,
      workDate: new Date('2027-03-10T00:00:00.000Z'),
      checkInAt: new Date('2027-03-10T08:00:00+07:00'),
      checkOutAt: checkedOut ? new Date('2027-03-10T17:00:00+07:00') : null,
      shiftStartMinute: 480,
      shiftEndMinute: 1020,
    },
  });
}

async function countReminded(): Promise<number> {
  return prisma.attendanceRecord.count({ where: { checkoutReminderSentAt: { not: null } } });
}

describe('AC-6.07 an employee who did not check out gets a reminder in their language', () => {
  describe('given An reads English and did not check out, Bình is deactivated, and Chi checked out', () => {
    beforeEach(async () => {
      await addDay(
        await addEmployee('NV001', 'Nguyễn Văn An', { language: 'EN', status: 'ACTIVE' }),
        false,
      );
      await addDay(
        await addEmployee('NV002', 'Lê Văn Bình', { language: 'VI', status: 'DEACTIVATED' }),
        false,
      );
      await addDay(
        await addEmployee('NV003', 'Trần Thị Chi', { language: 'VI', status: 'ACTIVE' }),
        true,
      );
    });

    it('when the job runs in the evening, then only An gets a reminder, in English', async () => {
      const result = await runJob();

      expect(result).toEqual({ sent: 1, failed: 0 });
      expect(mail.sent.map(({ to }) => to)).toEqual(['nv001@emmaworks.store']);
      expect(mail.sent[0].subject).toMatch(/^Remember to check out for /);
    });

    it('when the job runs twice, then An gets one reminder', async () => {
      await runJob();

      await runJob();

      expect(mail.sent).toHaveLength(1);
      expect(await countReminded()).toBe(1);
    });
  });

  describe('given An and Dung did not check out and the first email fails', () => {
    beforeEach(async () => {
      await addDay(
        await addEmployee('NV001', 'Nguyễn Văn An', { language: 'VI', status: 'ACTIVE' }),
        false,
      );
      await addDay(
        await addEmployee('NV004', 'Phạm Thị Dung', { language: 'VI', status: 'ACTIVE' }),
        false,
      );
      mail.failNext = true;
    });

    it('when the job runs, then it sends the other reminder and fails so the scheduler retries it', async () => {
      const run = runJob();

      await expect(run).rejects.toThrow('1 checkout reminders could not be sent');
      expect(mail.sent).toHaveLength(1);
      expect(await countReminded()).toBe(1);
    });

    it('when the job runs, then the failure is logged with the account', async () => {
      await runJob().catch(() => undefined);

      const failures = logLines
        .map((line) => JSON.parse(line) as { event?: string })
        .filter(({ event }) => event === 'job.checkout-reminder.failed');
      expect(failures).toHaveLength(1);
    });
  });
});
