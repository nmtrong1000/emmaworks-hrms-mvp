import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Role } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService } from '@api/common/files/file.service';
import { JsonLogger } from '@api/common/logging/json-logger';
import { MailSender } from '@api/common/mail/mail.service';
import { ApprovalReminderJob } from '@api/jobs/approval-reminder.job';
import { JobsModule } from '@api/jobs/jobs.module';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './support/fakes';
import { clearDatabase, setTestSettings } from './support/test-app';

type Name = 'an' | 'lan' | 'mai' | 'hung' | 'hoa';
type RequestKind = 'leave' | 'profile change' | 'correction' | 'overtime';

const MONDAY = '2027-03-08';
const TUESDAY = '2027-03-09';
const SATURDAY = '2027-03-13';

const mail = new FakeMailSender();
const logLines: string[] = [];
let context: INestApplicationContext;
let prisma: PrismaService;
let employeeIds: Record<Name, string>;
let leaveTypeId: string;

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
  const department = await prisma.department.create({ data: { name: 'Kỹ thuật' } });
  const position = await prisma.position.create({ data: { name: 'Nhân viên' } });
  const leaveType = await prisma.leaveType.create({
    data: { name: 'Nghỉ không lương', paid: false, attachmentsAllowed: false },
  });
  leaveTypeId = leaveType.id;
  const add = async (name: Name, role: Role): Promise<string> => {
    const email = `${name}@emmaworks.store`;
    const employee = await prisma.employee.create({
      data: {
        code: name.toUpperCase(),
        fullName: name,
        workEmail: email,
        departmentId: department.id,
        positionId: position.id,
        startDate: new Date('2027-01-04T00:00:00.000Z'),
        contractType: 'INDEFINITE_TERM',
      },
    });
    await prisma.userAccount.create({
      data: { cognitoSub: `sub-${name}`, email, role, language: 'VI', employeeId: employee.id },
    });
    return employee.id;
  };
  employeeIds = {
    an: await add('an', 'EMPLOYEE'),
    lan: await add('lan', 'HR'),
    mai: await add('mai', 'HR'),
    hung: await add('hung', 'MANAGER'),
    hoa: await add('hoa', 'MANAGER'),
  };
});

function runJob(day: string = MONDAY) {
  return context.get(ApprovalReminderJob).run(new Date(`${day}T08:00:00+07:00`));
}

async function addRequest(
  kind: RequestKind,
  name: Name,
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED' = 'PENDING',
): Promise<void> {
  const employeeId = employeeIds[name];
  const day = new Date('2027-03-05T00:00:00.000Z');
  const reason = 'Việc gia đình';
  switch (kind) {
    case 'leave':
      await prisma.leaveRequest.create({
        data: {
          employeeId,
          leaveTypeId,
          startDate: day,
          startHalf: 'MORNING',
          endDate: day,
          endHalf: 'AFTERNOON',
          reason,
          status,
        },
      });
      break;
    case 'profile change':
      await prisma.profileChangeRequest.create({
        data: { employeeId, proposedValues: { phone: '0901234567' }, status },
      });
      break;
    case 'correction':
      await prisma.correctionRequest.create({
        data: {
          employeeId,
          workDate: day,
          proposedCheckInAt: new Date('2027-03-05T08:00:00+07:00'),
          reason,
          status,
        },
      });
      break;
    case 'overtime':
      await prisma.overtimeRequest.create({
        data: {
          employeeId,
          workDate: day,
          startAt: new Date('2027-03-05T17:00:00+07:00'),
          endAt: new Date('2027-03-05T19:00:00+07:00'),
          reason,
          status,
        },
      });
      break;
  }
}

async function deactivate(name: Name): Promise<void> {
  await prisma.userAccount.update({
    where: { employeeId: employeeIds[name] },
    data: { status: 'DEACTIVATED' },
  });
}

function listRecipients(): string[] {
  return mail.sent.map(({ to }) => to.split('@')[0]).sort();
}

describe('every working day at 08:00 each approver gets one email about the requests that wait', () => {
  describe('given no request is pending', () => {
    it('when the job runs, then nobody is emailed', async () => {
      await addRequest('leave', 'an', 'APPROVED');
      await addRequest('profile change', 'an', 'REJECTED');
      await addRequest('overtime', 'an', 'CANCELLED');

      expect(await runJob()).toEqual({ sent: 0, failed: 0 });
      expect(mail.sent).toEqual([]);
    });
  });

  describe('given An sent two leave requests and one of each other kind', () => {
    beforeEach(async () => {
      await addRequest('leave', 'an');
      await addRequest('leave', 'an');
      await addRequest('profile change', 'an');
      await addRequest('correction', 'an');
      await addRequest('overtime', 'an');
    });

    it('when the job runs, then each HR user gets one email with the numbers', async () => {
      await runJob();

      expect(listRecipients()).toEqual(['lan', 'mai']);
      expect(mail.sent[0].subject).toBe('Bạn có 5 yêu cầu chờ duyệt');
      expect(mail.sent[0].text).toContain(
        'Bạn có 5 yêu cầu chờ duyệt: 2 nghỉ phép, 1 thay đổi hồ sơ, 1 sửa công, 1 tăng ca.',
      );
      expect(mail.sent[0].text).toMatch(/\/approvals\/leave$/m);
    });

    it('when Lan reads English, then her email is in English', async () => {
      await prisma.userAccount.update({
        where: { employeeId: employeeIds.lan },
        data: { language: 'EN' },
      });

      await runJob();

      expect(mail.sent.find(({ to }) => to.startsWith('lan@'))?.subject).toBe(
        'Requests waiting for your approval: 5',
      );
    });

    it('when no HR user is active, then the Managers are emailed', async () => {
      await deactivate('lan');
      await deactivate('mai');

      await runJob();

      expect(listRecipients()).toEqual(['hoa', 'hung']);
    });

    it('when the job runs twice that day, then each HR user gets one email', async () => {
      await runJob();

      await runJob();

      expect(listRecipients()).toEqual(['lan', 'mai']);
    });

    it('when they still wait the next day, then the HR users are emailed again', async () => {
      await runJob(MONDAY);

      await runJob(TUESDAY);

      expect(listRecipients()).toEqual(['lan', 'lan', 'mai', 'mai']);
    });

    it('when the first email fails, then the retried run sends only that one', async () => {
      mail.failNext = true;

      await expect(runJob()).rejects.toThrow('1 approval reminders could not be sent');
      expect(listRecipients()).toEqual(['mai']);
      expect(logLines.filter((line) => line.includes('job.approval-reminder.failed'))).toHaveLength(
        1,
      );

      await runJob();

      expect(listRecipients()).toEqual(['lan', 'mai']);
    });
  });

  describe('given only an overtime request waits', () => {
    it('when the job runs, then the button opens the overtime page', async () => {
      await addRequest('overtime', 'an');

      await runJob();

      expect(mail.sent[0].text).toMatch(/\/approvals\/overtime$/m);
    });
  });

  describe('given an HR user or a Manager sent a request', () => {
    it.each<Name>(['mai', 'hung'])(
      'when %s sent it, then only the Managers are emailed',
      async (sender) => {
        await addRequest('leave', sender);

        await runJob();

        expect(listRecipients()).toEqual(['hoa', 'hung']);
      },
    );
  });

  describe('given An has a pending request and the day may be off', () => {
    beforeEach(() => addRequest('leave', 'an'));

    async function addCalendarEntry(type: 'DAY_OFF' | 'WORKING_DAY', day: string): Promise<void> {
      const date = new Date(`${day}T00:00:00.000Z`);
      await prisma.workingCalendarEntry.create({
        data: { name: 'Lịch công ty', type, startDate: date, endDate: date },
      });
    }

    it('when it is Saturday, then nobody is emailed', async () => {
      await runJob(SATURDAY);

      expect(mail.sent).toEqual([]);
    });

    it('when Monday is a public holiday, then nobody is emailed', async () => {
      await addCalendarEntry('DAY_OFF', MONDAY);

      await runJob(MONDAY);

      expect(mail.sent).toEqual([]);
    });

    it('when Saturday is a make-up working day, then the HR users are emailed', async () => {
      await addCalendarEntry('WORKING_DAY', SATURDAY);

      await runJob(SATURDAY);

      expect(listRecipients()).toEqual(['lan', 'mai']);
    });
  });
});
