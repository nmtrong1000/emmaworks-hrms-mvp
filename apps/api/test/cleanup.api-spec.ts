import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FileService } from '@api/common/files/file.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { MailSender } from '@api/common/mail/mail.service';
import { CleanupJob } from '@api/jobs/cleanup.job';
import { JobsModule } from '@api/jobs/jobs.module';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './support/fakes';
import { clearDatabase, setTestSettings } from './support/test-app';

const directory = new FakeUserDirectory();
const files = new FakeFileService();
let context: INestApplicationContext;
let prisma: PrismaService;

const JULY_1_2032_0030_IN_VIETNAM = new Date('2032-06-30T17:30:00.000Z');
const JULY_2_2032_1000_IN_VIETNAM = new Date('2032-07-02T03:00:00.000Z');

beforeAll(async () => {
  setTestSettings();
  // The jobs are not given the column encryption key.
  delete process.env['COLUMN_KEY'];
  const moduleRef = await Test.createTestingModule({ imports: [JobsModule] })
    .overrideProvider(UserDirectory)
    .useValue(directory)
    .overrideProvider(MailSender)
    .useValue(new FakeMailSender())
    .overrideProvider(FileService)
    .useValue(files)
    .compile();
  context = await moduleRef.init();
  prisma = context.get(PrismaService);
});

afterAll(() => context.close());

beforeEach(async () => {
  await clearDatabase(context);
  directory.reset();
  files.reset();
});

function runJob(now: Date) {
  return context.get(CleanupJob).run(now);
}

async function addResigned(code: string, lastWorkingDay: string | null): Promise<string> {
  const department = await prisma.department.create({ data: { name: `D-${code}` } });
  const position = await prisma.position.create({ data: { name: `P-${code}` } });
  const employee = await prisma.employee.create({
    data: {
      code,
      fullName: `Employee ${code}`,
      workEmail: `${code.toLowerCase()}@emmaworks.store`,
      departmentId: department.id,
      positionId: position.id,
      startDate: new Date('2020-01-01T00:00:00.000Z'),
      contractType: 'INDEFINITE_TERM',
      status: lastWorkingDay === null ? 'ACTIVE' : 'RESIGNED',
      lastWorkingDay: lastWorkingDay === null ? null : new Date(`${lastWorkingDay}T00:00:00.000Z`),
    },
  });
  const user = directory.addUser(employee.workEmail, 'EMPLOYEE');
  await prisma.userAccount.create({
    data: {
      cognitoSub: user.sub,
      email: employee.workEmail,
      role: 'EMPLOYEE',
      status: lastWorkingDay === null ? 'ACTIVE' : 'CLOSED',
      language: 'VI',
      employeeId: employee.id,
    },
  });
  return employee.id;
}

async function addDocument(employeeId: string, documentId: string): Promise<void> {
  await prisma.employeeDocument.create({
    data: {
      id: documentId,
      employeeId,
      type: 'ID_CARD_COPY',
      fileName: 'hop-dong.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1000,
    },
  });
  files.files.set(`employees/${employeeId}/${documentId}`, {
    sizeBytes: 1000,
    contentType: 'application/pdf',
  });
}

async function addAuditEntry(createdAt: string): Promise<void> {
  await prisma.auditLogEntry.create({
    data: {
      actorAccountId: null,
      action: 'UPDATE',
      entityType: 'DEPARTMENT',
      entityId: '00000000-0000-4000-8000-000000000000',
      changes: [],
      createdAt: new Date(createdAt),
    },
  });
}

describe('AC-3.09 the clean-up job deletes old personal data', () => {
  describe('given NV001 left on 2027-06-30, NV002 on 2027-07-01, and NV003 still works', () => {
    let expired: string;
    let kept: string;
    let active: string;

    beforeEach(async () => {
      expired = await addResigned('NV001', '2027-06-30');
      kept = await addResigned('NV002', '2027-07-01');
      active = await addResigned('NV003', null);
    });

    it('when the job runs at 00:30 on 2032-07-01 in Vietnam, then only NV001 is deleted', async () => {
      const result = await runJob(JULY_1_2032_0030_IN_VIETNAM);

      expect(result.employees).toBe(1);
      const remaining = await prisma.employee.findMany({ select: { id: true } });
      expect(remaining.map(({ id }) => id).sort()).toEqual([kept, active].sort());
    });

    it('when the job runs at 00:30 on 2032-07-01 in Vietnam, then NV001’s account and Cognito user are deleted', async () => {
      await runJob(JULY_1_2032_0030_IN_VIETNAM);

      expect(await prisma.userAccount.count({ where: { employeeId: expired } })).toBe(0);
      expect(directory.findByEmail('nv001@emmaworks.store')).toBeUndefined();
      expect(directory.findByEmail('nv002@emmaworks.store')).toBeDefined();
    });

    it('when only the contract of NV001 has a file, then the contract and the file are deleted', async () => {
      const fileId = '00000000-0000-4000-8000-000000000009';
      const day = new Date('2020-01-01T00:00:00.000Z');
      await prisma.contract.create({
        data: {
          employeeId: expired,
          number: '001/2020/HĐLĐ',
          type: 'INDEFINITE_TERM',
          startDate: day,
          versions: {
            create: {
              sequence: 0,
              effectiveFrom: day,
              jobTitle: 'Kế toán',
              workplace: 'Hà Nội',
              salary: 'encrypted',
              signedCopyFileId: fileId,
            },
          },
        },
      });
      files.files.set(`employees/${expired}/contracts/${fileId}`, {
        sizeBytes: 1000,
        contentType: 'application/pdf',
      });

      await runJob(JULY_1_2032_0030_IN_VIETNAM);

      expect([await prisma.contract.count(), files.files.size]).toEqual([0, 0]);
    });

    it('when the job runs twice, then the second run deletes nothing more', async () => {
      await runJob(JULY_1_2032_0030_IN_VIETNAM);

      const second = await runJob(JULY_1_2032_0030_IN_VIETNAM);

      expect(second.employees).toBe(0);
      expect(await prisma.employee.count()).toBe(2);
    });
  });

  describe('given entries from 06:59 and 07:00 on 2030-07-01 in Vietnam', () => {
    beforeEach(async () => {
      await addAuditEntry('2030-06-30T23:59:59.000Z');
      await addAuditEntry('2030-07-01T00:00:00.000Z');
    });

    it('when the job runs on 2032-07-02, then both are deleted', async () => {
      const result = await runJob(JULY_2_2032_1000_IN_VIETNAM);

      expect(result.auditLogEntries).toBe(2);
      expect(await prisma.auditLogEntry.count({ where: { entityType: 'DEPARTMENT' } })).toBe(0);
    });
  });

  describe('given an entry from 00:00 on 2030-07-02 in Vietnam', () => {
    beforeEach(async () => {
      await addAuditEntry('2030-07-01T17:00:00.000Z');
    });

    it('when the job runs on 2032-07-02, then it is kept', async () => {
      const result = await runJob(JULY_2_2032_1000_IN_VIETNAM);

      expect(result.auditLogEntries).toBe(0);
    });
  });
});

describe('AC-4.08 the clean-up job deletes the documents of deleted employees', () => {
  describe('given NV001 left 5 years ago and NV002 did not', () => {
    let expired: string;
    let kept: string;

    beforeEach(async () => {
      expired = await addResigned('NV001', '2027-06-30');
      kept = await addResigned('NV002', '2027-07-01');
      await addDocument(expired, '00000000-0000-4000-8000-000000000011');
      await addDocument(kept, '00000000-0000-4000-8000-000000000012');
    });

    it('when the job runs, then only NV001’s files are deleted', async () => {
      await runJob(JULY_1_2032_0030_IN_VIETNAM);

      expect([...files.files.keys()]).toEqual([
        `employees/${kept}/00000000-0000-4000-8000-000000000012`,
      ]);
      expect(await prisma.employeeDocument.count({ where: { employeeId: expired } })).toBe(0);
    });
  });
});

describe('AC-7.08 leave after the last working day is cancelled', () => {
  describe('given NV001 left on 2027-06-30 with leave on 2027-06-30 and 2027-07-01', () => {
    let before: { id: string };
    let after: { id: string };

    beforeEach(async () => {
      const employeeId = await addResigned('NV001', '2027-06-30');
      const annual = await prisma.leaveType.findFirstOrThrow({ where: { code: 'ANNUAL' } });
      const addRequest = (date: string) =>
        prisma.leaveRequest.create({
          data: {
            employeeId,
            leaveTypeId: annual.id,
            startDate: new Date(`${date}T00:00:00.000Z`),
            startHalf: 'MORNING',
            endDate: new Date(`${date}T00:00:00.000Z`),
            endHalf: 'AFTERNOON',
            reason: 'Việc gia đình',
            status: 'APPROVED',
          },
        });
      before = await addRequest('2027-06-30');
      after = await addRequest('2027-07-01');
    });

    it('when the job runs on 2027-07-01, then only the later leave is cancelled', async () => {
      const result = await runJob(new Date('2027-07-01T02:00:00.000Z'));

      expect(result.leaveRequests).toBe(1);
      const requests = await prisma.leaveRequest.findMany({
        select: { id: true, status: true, cancelCause: true },
      });
      expect(requests).toEqual(
        expect.arrayContaining([
          { id: before.id, status: 'APPROVED', cancelCause: null },
          { id: after.id, status: 'CANCELLED', cancelCause: 'RESIGNATION' },
        ]),
      );
    });
  });
});
