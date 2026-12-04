import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaService } from '@api/common/database/prisma.service';
import { MailSender } from '@api/common/mail/mail.service';
import { CleanupJob } from '@api/jobs/cleanup.job';
import { JobsModule } from '@api/jobs/jobs.module';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeMailSender, FakeUserDirectory } from './support/fakes';
import { clearDatabase, setTestSettings } from './support/test-app';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('clean-up job', () => {
  const directory = new FakeUserDirectory();
  let context: INestApplicationContext;
  let prisma: PrismaService;

  beforeAll(async () => {
    setTestSettings();
    const moduleRef = await Test.createTestingModule({ imports: [JobsModule] })
      .overrideProvider(UserDirectory)
      .useValue(directory)
      .overrideProvider(MailSender)
      .useValue(new FakeMailSender())
      .compile();
    context = await moduleRef.init();
    prisma = context.get(PrismaService);
  });

  afterAll(() => context.close());

  beforeEach(async () => {
    await clearDatabase(context);
    directory.reset();
  });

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
        lastWorkingDay:
          lastWorkingDay === null ? null : new Date(`${lastWorkingDay}T00:00:00.000Z`),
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

  it('AC-3.09 deletes employees 5 years after the last working day, with their accounts', async () => {
    const expired = await addResigned('NV001', '2027-06-30');
    const kept = await addResigned('NV002', '2027-07-01');
    const active = await addResigned('NV003', null);

    // 01/07/2032 00:30 in Asia/Ho_Chi_Minh, still 30/06/2032 in UTC.
    const result = await context.get(CleanupJob).run(new Date('2032-06-30T17:30:00.000Z'));

    expect(result.employees).toBe(1);
    const remaining = await prisma.employee.findMany({ select: { id: true } });
    expect(remaining.map(({ id }) => id).sort()).toEqual([kept, active].sort());
    expect(await prisma.userAccount.count({ where: { employeeId: expired } })).toBe(0);
    expect(directory.findByEmail('nv001@emmaworks.store')).toBeUndefined();
    expect(directory.findByEmail('nv002@emmaworks.store')).toBeDefined();
  });

  it('AC-3.09 deletes audit log entries older than 2 years', async () => {
    // 01/07/2030 06:59 and 07:00 in Asia/Ho_Chi_Minh.
    await addAuditEntry('2030-06-30T23:59:59.000Z');
    await addAuditEntry('2030-07-01T00:00:00.000Z');

    // 02/07/2032 in Asia/Ho_Chi_Minh: entries before 02/07/2030 00:00 are deleted.
    const result = await context.get(CleanupJob).run(new Date('2032-07-02T03:00:00.000Z'));

    expect(result.auditLogEntries).toBe(2);
    expect(await prisma.auditLogEntry.count({ where: { entityType: 'DEPARTMENT' } })).toBe(0);
  });

  it('AC-3.09 keeps audit log entries from the last 2 years', async () => {
    await addAuditEntry('2030-07-01T17:00:00.000Z');

    const result = await context.get(CleanupJob).run(new Date('2032-07-02T03:00:00.000Z'));

    expect(result.auditLogEntries).toBe(0);
  });

  it('AC-3.09 gives the same result when it runs twice', async () => {
    await addResigned('NV001', '2027-06-30');
    const job = context.get(CleanupJob);

    await job.run(new Date('2032-07-01T03:00:00.000Z'));
    const second = await job.run(new Date('2032-07-01T03:00:00.000Z'));

    expect(second.employees).toBe(0);
    expect(await prisma.employee.count()).toBe(0);
  });
});
