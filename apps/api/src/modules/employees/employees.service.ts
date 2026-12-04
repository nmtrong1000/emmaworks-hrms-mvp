import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import {
  AuditLogService,
  type AuditValue,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getToday, parseDay, subtractYears } from '@api/common/http/dates';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type { Department, Employee, Position } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, EmployeeStatus } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  type EmployeeAccount,
} from '@api/modules/administration/administration.service';
import type {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  InviteEmployeeDto,
  ListEmployeesQueryDto,
  UpdateEmployeeDto,
} from './dto/employee.dto';
import { EmployeesErrorCode } from './employees.errors';
import { isUniqueViolation } from '@api/common/database/prisma-errors';

/** Years a resigned employee's data is kept after the last working day (BRD 5.6, NFR-20). */
export const RESIGNED_RETENTION_YEARS = 5;

type EmployeeWithUnits = Employee & {
  department: Pick<Department, 'name'>;
  position: Pick<Position, 'name'>;
};

/** Only the names of the department and position, not the whole rows. */
const UNIT_NAMES = {
  department: { select: { name: true } },
  position: { select: { name: true } },
} as const;

function toOptionalDay(value: string | null | undefined): Date | null | undefined {
  return value === undefined ? undefined : value === null ? null : parseDay(value);
}

/** The profile fields the audit log records; values are kept, but Admin does not see them. */
function toAuditSnapshot(employee: Employee): Readonly<Record<string, AuditValue>> {
  return {
    code: employee.code,
    fullName: employee.fullName,
    workEmail: employee.workEmail,
    dateOfBirth: employee.dateOfBirth === null ? null : formatDay(employee.dateOfBirth),
    gender: employee.gender,
    phone: employee.phone,
    address: employee.address,
    departmentId: employee.departmentId,
    positionId: employee.positionId,
    startDate: formatDay(employee.startDate),
    contractType: employee.contractType,
    status: employee.status,
    lastWorkingDay: employee.lastWorkingDay === null ? null : formatDay(employee.lastWorkingDay),
  };
}

function toEmployeeDto(
  employee: EmployeeWithUnits,
  account: EmployeeAccount | undefined,
  isOwnProfile: boolean,
): EmployeeDto {
  return {
    id: employee.id,
    code: employee.code,
    fullName: employee.fullName,
    workEmail: employee.workEmail,
    dateOfBirth: employee.dateOfBirth === null ? null : formatDay(employee.dateOfBirth),
    gender: employee.gender,
    phone: employee.phone,
    address: employee.address,
    departmentId: employee.departmentId,
    departmentName: employee.department.name,
    positionId: employee.positionId,
    positionName: employee.position.name,
    startDate: formatDay(employee.startDate),
    contractType: employee.contractType,
    status: employee.status,
    lastWorkingDay: employee.lastWorkingDay === null ? null : formatDay(employee.lastWorkingDay),
    account: account ?? null,
    isOwnProfile,
  };
}

/** HLD C3 "Employees": employee profiles (BRD 4.1); departments and positions have their own services. */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  // Employee profiles

  /** HR sees every column; Admin sees only name, work email and account (BRD 4.5). */
  async listEmployees(
    query: ListEmployeesQueryDto,
    user: CurrentUser,
  ): Promise<Paged<EmployeeListItemDto>> {
    const withAccount =
      query.hasAccount === undefined
        ? undefined
        : await this.administration.listLinkedEmployeeIds();
    const where: Prisma.EmployeeWhereInput = {
      status: query.status,
      departmentId: query.departmentId,
      ...(withAccount === undefined
        ? {}
        : { id: query.hasAccount === true ? { in: withAccount } : { notIn: withAccount } }),
      ...(query.q === undefined
        ? {}
        : {
            OR: [
              { fullName: { contains: query.q, mode: 'insensitive' } },
              { workEmail: { contains: query.q, mode: 'insensitive' } },
              { code: { contains: query.q, mode: 'insensitive' } },
            ],
          }),
    };
    const [employees, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        orderBy: { fullName: 'asc' },
        include: UNIT_NAMES,
        ...getPageWindow(query),
      }),
      this.prisma.employee.count({ where }),
    ]);
    const accounts = await this.administration.findByEmployeeIds(employees.map(({ id }) => id));
    const isHr = user.role === Role.HR;
    const items = employees.map((employee): EmployeeListItemDto => ({
      id: employee.id,
      fullName: employee.fullName,
      workEmail: employee.workEmail,
      account: accounts.get(employee.id) ?? null,
      code: isHr ? employee.code : null,
      departmentName: isHr ? employee.department.name : null,
      positionName: isHr ? employee.position.name : null,
      status: isHr ? employee.status : null,
    }));
    return Paged.of(items, total, query);
  }

  async getEmployee(id: string, user: CurrentUser): Promise<EmployeeDto> {
    const [employee, accounts, ownId] = await Promise.all([
      this.findEmployee(id),
      this.administration.findByEmployeeIds([id]),
      this.administration.getEmployeeIdOf(user),
    ]);
    return toEmployeeDto(employee, accounts.get(id), ownId === id);
  }

  async createEmployee(input: CreateEmployeeDto, actor: CurrentUser): Promise<EmployeeDto> {
    if (await this.administration.isEmailTaken(input.workEmail)) {
      throw new ConflictException('An account already uses this email');
    }
    const actorAccountId = await this.administration.getActorAccountId(actor);
    const employee = await this.prisma
      .$transaction(async (client) => {
        const created = await client.employee.create({
          data: {
            code: input.code,
            fullName: input.fullName,
            workEmail: input.workEmail,
            dateOfBirth: toOptionalDay(input.dateOfBirth),
            gender: input.gender ?? null,
            phone: input.phone ?? null,
            address: input.address ?? null,
            departmentId: input.departmentId,
            positionId: input.positionId,
            startDate: parseDay(input.startDate),
            contractType: input.contractType,
          },
          include: UNIT_NAMES,
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: created.id,
          employeeId: created.id,
          changes: listChanges(null, toAuditSnapshot(created)),
        });
        return created;
      })
      .catch(this.rethrowWriteError);
    return toEmployeeDto(employee, undefined, false);
  }

  /** HR edits a profile, not their own; a new work email becomes the login email too. */
  async updateEmployee(
    id: string,
    input: UpdateEmployeeDto,
    actor: CurrentUser,
  ): Promise<EmployeeDto> {
    const before = await this.findEmployee(id);
    await this.refuseOwnProfile(id, actor);
    const actorAccountId = await this.administration.getActorAccountId(actor);
    if (input.workEmail !== undefined && input.workEmail !== before.workEmail) {
      if (await this.administration.isEmailTaken(input.workEmail, id)) {
        throw new ConflictException('An account already uses this email');
      }
      await this.administration.changeEmailForEmployee(id, input.workEmail, actorAccountId);
    }
    const employee = await this.prisma
      .$transaction(async (client) => {
        const updated = await client.employee.update({
          where: { id },
          data: {
            code: input.code,
            fullName: input.fullName,
            workEmail: input.workEmail,
            dateOfBirth: toOptionalDay(input.dateOfBirth),
            gender: input.gender,
            phone: input.phone,
            address: input.address,
            departmentId: input.departmentId,
            positionId: input.positionId,
            startDate: input.startDate === undefined ? undefined : parseDay(input.startDate),
            contractType: input.contractType,
          },
          include: UNIT_NAMES,
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: id,
          employeeId: id,
          changes: listChanges(toAuditSnapshot(before), toAuditSnapshot(updated)),
        });
        return updated;
      })
      .catch(this.rethrowWriteError);
    const accounts = await this.administration.findByEmployeeIds([id]);
    return toEmployeeDto(employee, accounts.get(id), false);
  }

  /** Resignation deactivates the account at once (BRD 5.6). */
  async resignEmployee(
    id: string,
    lastWorkingDay: string,
    actor: CurrentUser,
  ): Promise<EmployeeDto> {
    const before = await this.findEmployee(id);
    await this.refuseOwnProfile(id, actor);
    if (before.status === EmployeeStatus.RESIGNED) {
      throw new BusinessException(EmployeesErrorCode.RESIGNED, 'The employee has resigned');
    }
    const actorAccountId = await this.administration.getActorAccountId(actor);
    await this.administration.closeForEmployee(id, actorAccountId);
    const employee = await this.prisma.$transaction(async (client) => {
      const updated = await client.employee.update({
        where: { id },
        data: { status: EmployeeStatus.RESIGNED, lastWorkingDay: parseDay(lastWorkingDay) },
        include: UNIT_NAMES,
      });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.UPDATE,
        entityType: AuditEntityType.EMPLOYEE,
        entityId: id,
        employeeId: id,
        changes: listChanges(toAuditSnapshot(before), toAuditSnapshot(updated)),
      });
      return updated;
    });
    const accounts = await this.administration.findByEmployeeIds([id]);
    return toEmployeeDto(employee, accounts.get(id), false);
  }

  /** Only a profile without an account; one with an account ends by resignation. */
  async deleteEmployee(id: string, actor: CurrentUser): Promise<void> {
    const employee = await this.findEmployee(id);
    const accounts = await this.administration.findByEmployeeIds([id]);
    if (accounts.has(id)) {
      throw new BusinessException(
        EmployeesErrorCode.HAS_ACCOUNT,
        'A profile with an account cannot be deleted',
      );
    }
    const actorAccountId = await this.administration.getActorAccountId(actor);
    await this.prisma.$transaction(async (client) => {
      await client.employee.delete({ where: { id } });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.EMPLOYEE,
        entityId: id,
        employeeId: id,
        changes: listChanges(toAuditSnapshot(employee), null),
      });
    });
  }

  /** Admin invites the employee to an account at the profile's work email (BRD 4.4). */
  async inviteEmployee(
    id: string,
    input: InviteEmployeeDto,
    actor: CurrentUser,
  ): Promise<EmployeeListItemDto> {
    const employee = await this.findEmployee(id);
    if (employee.status === EmployeeStatus.RESIGNED) {
      throw new BusinessException(EmployeesErrorCode.RESIGNED, 'The employee has resigned');
    }
    if ((await this.administration.findByEmployeeIds([id])).has(id)) {
      throw new ConflictException('The employee already has an account');
    }
    await this.administration.invite(
      { email: employee.workEmail, role: input.role, language: input.language, employeeId: id },
      actor,
    );
    const accounts = await this.administration.findByEmployeeIds([id]);
    // Admin sees only name, work email and account (BRD 4.5).
    return {
      id: employee.id,
      fullName: employee.fullName,
      workEmail: employee.workEmail,
      account: accounts.get(id) ?? null,
      code: null,
      departmentName: null,
      positionName: null,
      status: null,
    };
  }

  /**
   * Clean-up job: deletes employees whose last working day is more than 5 years ago, with
   * their accounts (BRD 5.6, NFR-20). Running it twice gives the same result.
   */
  async deleteExpiredEmployees(today: string = getToday()): Promise<number> {
    const cutoff = parseDay(subtractYears(today, RESIGNED_RETENTION_YEARS));
    const expired = await this.prisma.employee.findMany({
      where: { status: EmployeeStatus.RESIGNED, lastWorkingDay: { lt: cutoff } },
      select: { id: true },
    });
    const ids = expired.map(({ id }) => id);
    if (ids.length === 0) {
      return 0;
    }
    await this.administration.deleteForEmployees(ids);
    await this.prisma.$transaction(async (client) => {
      await client.employee.deleteMany({ where: { id: { in: ids } } });
      await this.auditLog.recordMany(
        client,
        ids.map((id) => ({
          actorAccountId: null,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: id,
          employeeId: id,
          changes: [],
        })),
      );
    });
    return ids.length;
  }

  private async findEmployee(id: string): Promise<EmployeeWithUnits> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: UNIT_NAMES,
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return employee;
  }

  private async refuseOwnProfile(id: string, actor: CurrentUser): Promise<void> {
    if ((await this.administration.getEmployeeIdOf(actor)) === id) {
      throw new BusinessException(
        EmployeesErrorCode.OWN_PROFILE,
        'HR changes their own profile through a request',
      );
    }
  }

  /** Unique values give 409; a department or position that does not exist gives 404. */
  private readonly rethrowWriteError = (error: unknown): never => {
    if (isUniqueViolation(error)) {
      throw new ConflictException('The employee code or work email is taken');
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw new NotFoundException('No such department or position');
    }
    throw error;
  };
}
