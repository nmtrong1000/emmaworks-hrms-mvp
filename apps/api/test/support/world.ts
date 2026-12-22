import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Role } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './fakes';
import { clearDatabase, createTestApp, signToken } from './test-app';

const GROUP_BY_ROLE: Readonly<Record<Role, string>> = {
  ADMIN: 'Admin',
  HR: 'HR',
  MANAGER: 'Manager',
  EMPLOYEE: 'Employee',
};

export interface Actor {
  readonly accountId: string;
  readonly sub: string;
  readonly token: string;
}

const TEN_YEARS = 10 * 365 * 24 * 60 * 60;

export { FakeFileService, FakeMailSender, FakeUserDirectory };

interface ResponseLike {
  readonly body: unknown;
}

export interface ErrorBody {
  readonly code: string;
  readonly details: readonly { field: string; code: string }[];
}

// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- the test names the shape it expects.
export function readData<T = unknown>(response: ResponseLike): T {
  return (response.body as { data: T }).data;
}

export function readMeta(response: ResponseLike): {
  requestId: string;
  pagination?: { page: number; pageSize: number; total: number };
} {
  return (response.body as { meta: ReturnType<typeof readMeta> }).meta;
}

export function readError(response: ResponseLike): ErrorBody {
  return (response.body as { error: ErrorBody }).error;
}

export class TestWorld {
  readonly directory = new FakeUserDirectory();
  readonly mail = new FakeMailSender();
  readonly files = new FakeFileService();
  app!: INestApplication;

  async start(): Promise<void> {
    this.app = await createTestApp({
      directory: this.directory,
      mail: this.mail,
      files: this.files,
    });
  }

  /**
   * A second app on the same data, as a second Lambda instance: each app has one connection, so
   * two requests at the same moment need one app each.
   */
  startSecondApp(): Promise<INestApplication> {
    return createTestApp({ directory: this.directory, mail: this.mail, files: this.files });
  }

  async reset(): Promise<void> {
    await clearDatabase(this.app);
    this.directory.reset();
    this.mail.reset();
    this.files.reset();
    jest.useRealTimers();
  }

  /** Only `Date` is faked; timers stay real, so the database driver and Supertest keep working. */
  setNow(moment: string): void {
    jest.useFakeTimers({
      now: new Date(moment),
      doNotFake: [
        'hrtime',
        'nextTick',
        'performance',
        'queueMicrotask',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'requestIdleCallback',
        'cancelIdleCallback',
        'setImmediate',
        'clearImmediate',
        'setInterval',
        'clearInterval',
        'setTimeout',
        'clearTimeout',
      ],
    });
  }

  async stop(): Promise<void> {
    await this.app.close();
  }

  get prisma(): PrismaService {
    return this.app.get(PrismaService);
  }

  async addActor(email: string, role: Role, employeeId: string | null = null): Promise<Actor> {
    const user = this.directory.addUser(email, role);
    const account = await this.prisma.userAccount.create({
      data: { cognitoSub: user.sub, email, role, language: 'VI', employeeId },
    });
    return { accountId: account.id, sub: user.sub, token: this.tokenFor(user.sub, role) };
  }

  /** Valid for 10 years, as a test may set the time years ahead with `setNow`. */
  tokenFor(sub: string, role: Role): string {
    return `Bearer ${signToken({ sub, groups: [GROUP_BY_ROLE[role]], expiresIn: TEN_YEARS })}`;
  }

  http(): ReturnType<typeof request> {
    return request(this.app.getHttpServer());
  }

  async addDepartment(name: string): Promise<string> {
    return (await this.prisma.department.create({ data: { name } })).id;
  }

  async addPosition(name: string): Promise<string> {
    return (await this.prisma.position.create({ data: { name } })).id;
  }

  async addShift(name = 'Ca hành chính', startTime = '08:00', endTime = '17:00'): Promise<string> {
    const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
    const shift = await this.prisma.shift.create({
      data: { name, startMinute: toMinutes(startTime), endMinute: toMinutes(endTime) },
    });
    return shift.id;
  }

  async addEmployee(
    fields: { code: string; fullName: string; workEmail: string },
    units?: { departmentId: string; positionId: string },
  ): Promise<string> {
    const departmentId = units?.departmentId ?? (await this.addDepartment(`D-${fields.code}`));
    const positionId = units?.positionId ?? (await this.addPosition(`P-${fields.code}`));
    const employee = await this.prisma.employee.create({
      data: {
        ...fields,
        departmentId,
        positionId,
        startDate: new Date('2027-03-01T00:00:00.000Z'),
        contractType: 'PROBATION',
      },
    });
    return employee.id;
  }
}
