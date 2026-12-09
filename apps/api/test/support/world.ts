import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { Role } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { FakeFileService, FakeMailSender, FakeUserDirectory } from './fakes';
import { clearDatabase, createTestApp, signToken } from './test-app';

const GROUP_BY_ROLE: Readonly<Record<Role, string>> = {
  ADMIN: 'Admin',
  HR: 'HR',
  EMPLOYEE: 'Employee',
};

export interface Actor {
  readonly accountId: string;
  readonly sub: string;
  readonly token: string;
}

/** The app with its fakes, and helpers to set up users and data for one test file. */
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

  async reset(): Promise<void> {
    await clearDatabase(this.app);
    this.directory.reset();
    this.mail.reset();
    this.files.reset();
  }

  async stop(): Promise<void> {
    await this.app.close();
  }

  get prisma(): PrismaService {
    return this.app.get(PrismaService);
  }

  /** A user who exists in Cognito and has an account, logged in. */
  async addActor(email: string, role: Role, employeeId: string | null = null): Promise<Actor> {
    const user = this.directory.addUser(email, role);
    const account = await this.prisma.userAccount.create({
      data: { cognitoSub: user.sub, email, role, language: 'VI', employeeId },
    });
    return { accountId: account.id, sub: user.sub, token: this.tokenFor(user.sub, role) };
  }

  tokenFor(sub: string, role: Role): string {
    return `Bearer ${signToken({ sub, groups: [GROUP_BY_ROLE[role]] })}`;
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

  /** An employee profile written straight to the database. */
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

export { FakeFileService, FakeMailSender, FakeUserDirectory };

/** A response as the API envelope types it (docs/conventions/API_DESIGN.md). */
interface ResponseLike {
  readonly body: unknown;
}

export interface ErrorBody {
  readonly code: string;
  readonly details: readonly { field: string; code: string }[];
}

/** `data` of a success response, typed by the test. */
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
