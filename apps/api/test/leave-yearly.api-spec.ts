import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { FileService } from '@api/common/files/file.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { MailSender } from '@api/common/mail/mail.service';
import { JobsModule } from '@api/jobs/jobs.module';
import { LeaveYearlyJob } from '@api/jobs/leave-yearly.job';
import { UserDirectory } from '@api/modules/administration/adapter/user-directory';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './support/fakes';
import { clearDatabase, setTestSettings } from './support/test-app';

// Needs the local PostgreSQL: docker compose up -d. Settings come from the environment (.env.example).
describe('yearly leave job', () => {
  let context: INestApplicationContext;
  let prisma: PrismaService;

  beforeAll(async () => {
    setTestSettings();
    delete process.env['COLUMN_KEY'];
    const moduleRef = await Test.createTestingModule({ imports: [JobsModule] })
      .overrideProvider(UserDirectory)
      .useValue(new FakeUserDirectory())
      .overrideProvider(MailSender)
      .useValue(new FakeMailSender())
      .overrideProvider(FileService)
      .useValue(new FakeFileService())
      .compile();
    context = await moduleRef.init();
    prisma = context.get(PrismaService);
  });

  afterAll(() => context.close());

  beforeEach(() => clearDatabase(context));

  async function addEmployee(
    code: string,
    gender: 'MALE' | 'FEMALE' | null,
    officialStartDate: string | null,
  ): Promise<string> {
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
        gender,
        officialStartDate:
          officialStartDate === null ? null : new Date(`${officialStartDate}T00:00:00.000Z`),
      },
    });
    return employee.id;
  }

  async function findEntitlement(employeeId: string, year: number) {
    return prisma.leaveEntitlement.findUnique({
      where: { employeeId_year: { employeeId, year } },
    });
  }

  it('AC-7.03 grants each active employee the year by service, keeps opening balances, and runs twice safely', async () => {
    const an = await addEmployee('NV001', 'MALE', '2027-07-15');
    const mai = await addEmployee('NV002', 'FEMALE', '2024-03-01');
    const lan = await addEmployee('NV003', 'FEMALE', null);
    const binh = await addEmployee('NV004', 'MALE', '2025-01-01');
    await prisma.leaveEntitlement.create({
      data: {
        employeeId: binh,
        year: 2028,
        entitledDays: '9',
        source: 'OPENING_BALANCE',
        carryOverCap: '6',
      },
    });

    const job = context.get(LeaveYearlyJob);
    const now = new Date('2028-01-01T00:05:00+07:00');
    expect(await job.run(now)).toEqual({ granted: 3, notCalculated: 1 });
    expect(await job.run(now)).toEqual({ granted: 3, notCalculated: 1 });

    expect((await findEntitlement(an, 2028))?.entitledDays.toString()).toBe('12');
    expect((await findEntitlement(mai, 2028))?.entitledDays.toString()).toBe('16.5');
    expect(await findEntitlement(lan, 2028)).toBeNull();
    expect(await findEntitlement(binh, 2028)).toMatchObject({ source: 'OPENING_BALANCE' });
    expect((await findEntitlement(binh, 2028))?.entitledDays.toString()).toBe('9');
  });
});
