import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import {
  AuditLogService,
  type AuditValue,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  formatDay,
  formatOptionalDay,
  getToday,
  parseDay,
  subtractYears,
} from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type { Department, Employee, Position } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ContractType,
  EmployeeStatus,
  type Gender,
} from '@api/generated/prisma/enums';
import {
  AdministrationService,
  type EmployeeAccount,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.service';
import type {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  InviteEmployeeDto,
  ListEmployeesQueryDto,
  OwnProfileDto,
  UpdateEmployeeDto,
} from './dto/employee.dto';
import { EmployeesErrorCode } from './employees.errors';
import { isUniqueViolation, isUniqueViolationOn } from '@api/common/database/prisma-errors';
import { EmployeeDocumentService } from './employee-document.service';
import { ShiftService } from './shift.service';
import {
  type PersonalDetails,
  checkNationalIdFits,
  maskAuditChanges,
  pickPersonalDetails,
  readPersonalDetails,
  toEmployeeColumns,
} from '@api/modules/employees/helpers/personal-details';
import { resolveOfficialStart } from '@api/modules/employees/helpers/contract';

/** Years a resigned employee's data is kept after the last working day (NFR-20). */
export const RESIGNED_RETENTION_YEARS = 5;

export type EmployeeWithUnits = Employee & {
  department: Pick<Department, 'name'>;
  position: Pick<Position, 'name'>;
};

/** Only the names of the department and position, not the whole rows. */
export const UNIT_NAMES = {
  department: { select: { name: true } },
  position: { select: { name: true } },
} as const;

const NO_PERSONAL_DETAILS: PersonalDetails = {
  dateOfBirth: null,
  gender: null,
  phone: null,
  address: null,
  nationalIdNumber: null,
  nationalIdIssueDate: null,
  nationalIdIssuePlace: null,
  bankName: null,
  bankAccountNumber: null,
  bankAccountHolder: null,
};

/**
 * The profile fields the audit log records, in clear; `maskAuditChanges` masks the numbers.
 * Values are kept, but Admin does not see them.
 */
function toAuditSnapshot(
  employee: Employee,
  details: PersonalDetails,
): Readonly<Record<string, AuditValue>> {
  return {
    code: employee.code,
    fullName: employee.fullName,
    workEmail: employee.workEmail,
    ...details,
    departmentId: employee.departmentId,
    positionId: employee.positionId,
    startDate: formatDay(employee.startDate),
    officialStartDate: formatOptionalDay(employee.officialStartDate),
    contractType: employee.contractType,
    status: employee.status,
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
  };
}

export function toEmployeeDto(
  employee: EmployeeWithUnits,
  details: PersonalDetails,
  account: EmployeeAccount | undefined,
  isOwnProfile: boolean,
  /** `canApprove` of the logged-in HR user for this employee. */
  canApproveEmployee = true,
): EmployeeDto {
  return {
    id: employee.id,
    code: employee.code,
    fullName: employee.fullName,
    workEmail: employee.workEmail,
    ...details,
    departmentId: employee.departmentId,
    departmentName: employee.department.name,
    positionId: employee.positionId,
    positionName: employee.position.name,
    startDate: formatDay(employee.startDate),
    officialStartDate: formatOptionalDay(employee.officialStartDate),
    contractType: employee.contractType,
    status: employee.status,
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
    account: account ?? null,
    isOwnProfile,
    // The same rule as ShiftService.assign.
    canChangeShift: employee.status !== EmployeeStatus.RESIGNED && canApproveEmployee,
  };
}

/** What the Leave module reads about an employee. */
export interface LeaveProfile {
  readonly id: string;
  readonly code: string;
  readonly fullName: string;
  readonly status: EmployeeStatus;
  readonly contractType: ContractType;
  readonly gender: Gender | null;
  /** `YYYY-MM-DD` for every date. */
  readonly startDate: string;
  readonly officialStartDate: string | null;
  readonly lastWorkingDay: string | null;
}

const LEAVE_PROFILE_FIELDS = {
  id: true,
  code: true,
  fullName: true,
  status: true,
  contractType: true,
  gender: true,
  startDate: true,
  officialStartDate: true,
  lastWorkingDay: true,
} as const satisfies Prisma.EmployeeSelect;

function toLeaveProfile(
  employee: Prisma.EmployeeGetPayload<{ select: typeof LEAVE_PROFILE_FIELDS }>,
): LeaveProfile {
  return {
    ...employee,
    startDate: formatDay(employee.startDate),
    officialStartDate: formatOptionalDay(employee.officialStartDate),
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
  };
}

/** Employee profiles; departments and positions have their own services. */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
    private readonly cipher: ColumnCipher,
    private readonly documents: EmployeeDocumentService,
    private readonly shifts: ShiftService,
  ) {}

  // For the Leave module

  async findLeaveProfile(id: string): Promise<LeaveProfile | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: LEAVE_PROFILE_FIELDS,
    });
    return employee === null ? null : toLeaveProfile(employee);
  }

  /** The full name of each employee. */
  async findNames(ids: readonly string[]): Promise<Map<string, string>> {
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, fullName: true },
    });
    return new Map(employees.map(({ id, fullName }) => [id, fullName]));
  }

  /** Employees with this status, by code. */
  async listLeaveProfiles(status: EmployeeStatus): Promise<LeaveProfile[]> {
    const employees = await this.prisma.employee.findMany({
      where: { status },
      select: LEAVE_PROFILE_FIELDS,
      orderBy: { code: 'asc' },
    });
    return employees.map(toLeaveProfile);
  }

  // Employee profiles

  /** HR sees every column; Admin sees only name, work email and account. */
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
    const [employee, accounts, approver] = await Promise.all([
      this.findEmployee(id),
      this.administration.findByEmployeeIds([id]),
      this.administration.getApprover(user),
    ]);
    return toEmployeeDto(
      employee,
      readPersonalDetails(employee, this.cipher),
      accounts.get(id),
      isSelfApproval(approver, id),
      canApprove(approver, id),
    );
  }

  /** The logged-in user's own profile; 404 for Admin, who has none. */
  async getOwnProfile(user: CurrentUser): Promise<OwnProfileDto> {
    const id = await this.administration.getEmployeeIdOf(user);
    if (id === null) {
      throw new NotFoundException('You have no employee profile');
    }
    const [employee, accounts, approver] = await Promise.all([
      this.findEmployee(id),
      this.administration.findByEmployeeIds([id]),
      this.administration.getApprover(user),
    ]);
    const canManageDocuments = canApprove(approver, id);
    const profile = toEmployeeDto(
      employee,
      readPersonalDetails(employee, this.cipher),
      accounts.get(id),
      true,
      canManageDocuments,
    );
    return Object.assign(profile, { canManageDocuments });
  }

  async createEmployee(input: CreateEmployeeDto, actor: CurrentUser): Promise<EmployeeDto> {
    if (await this.administration.isEmailTaken(input.workEmail)) {
      throw new ConflictException('An account already uses this email');
    }
    const details = { ...NO_PERSONAL_DETAILS, ...pickPersonalDetails(input) };
    checkNationalIdFits(details);
    const officialStartDate = resolveOfficialStart({
      startDate: input.startDate,
      contractType: input.contractType,
      officialStartDate: input.officialStartDate,
      before: null,
    });
    await this.refuseTakenNationalId(details.nationalIdNumber, null);
    const actorAccountId = await this.administration.getActorAccountId(actor);
    const employee = await this.prisma
      .$transaction(async (client) => {
        const created = await client.employee.create({
          data: {
            code: input.code,
            fullName: input.fullName,
            workEmail: input.workEmail,
            ...toEmployeeColumns(details, this.cipher),
            departmentId: input.departmentId,
            positionId: input.positionId,
            startDate: parseDay(input.startDate),
            officialStartDate: officialStartDate === null ? null : parseDay(officialStartDate),
            contractType: input.contractType,
          },
          include: UNIT_NAMES,
        });
        await this.shifts.assignFirstShift(client, created, input.shiftId, actorAccountId);
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: created.id,
          employeeId: created.id,
          changes: maskAuditChanges(listChanges(null, toAuditSnapshot(created, details))),
        });
        return created;
      })
      .catch(this.rethrowWriteError);
    return toEmployeeDto(employee, details, undefined, false);
  }

  /** HR edits a profile, not their own; a new work email becomes the login email too. */
  async updateEmployee(
    id: string,
    input: UpdateEmployeeDto,
    actor: CurrentUser,
  ): Promise<EmployeeDto> {
    const before = await this.findEmployee(id);
    await this.refuseOwnProfile(id, actor);
    const detailsBefore = readPersonalDetails(before, this.cipher);
    const change = pickPersonalDetails(input);
    const detailsAfter = { ...detailsBefore, ...change };
    await this.checkNationalId(id, detailsBefore, detailsAfter);
    const officialStartBefore = formatOptionalDay(before.officialStartDate);
    const officialStartDate = resolveOfficialStart({
      startDate: input.startDate ?? formatDay(before.startDate),
      contractType: input.contractType ?? before.contractType,
      officialStartDate: input.officialStartDate,
      before: { contractType: before.contractType, officialStartDate: officialStartBefore },
    });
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
            ...toEmployeeColumns(change, this.cipher),
            departmentId: input.departmentId,
            positionId: input.positionId,
            startDate: input.startDate === undefined ? undefined : parseDay(input.startDate),
            officialStartDate: officialStartDate === null ? null : parseDay(officialStartDate),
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
          changes: maskAuditChanges(
            listChanges(
              toAuditSnapshot(before, detailsBefore),
              toAuditSnapshot(updated, detailsAfter),
            ),
          ),
        });
        return updated;
      })
      .catch(this.rethrowWriteError);
    const accounts = await this.administration.findByEmployeeIds([id]);
    return toEmployeeDto(employee, detailsAfter, accounts.get(id), false);
  }

  /** Resignation deactivates the account at once. */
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
        changes: listChanges(
          toAuditSnapshot(before, NO_PERSONAL_DETAILS),
          toAuditSnapshot(updated, NO_PERSONAL_DETAILS),
        ),
      });
      return updated;
    });
    const accounts = await this.administration.findByEmployeeIds([id]);
    return toEmployeeDto(
      employee,
      readPersonalDetails(employee, this.cipher),
      accounts.get(id),
      false,
    );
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
    // Files first: if this fails, the profile stays and the delete can be tried again.
    await this.documents.deleteFilesOf([id]);
    await this.prisma.$transaction(async (client) => {
      await client.employee.delete({ where: { id } });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.EMPLOYEE,
        entityId: id,
        employeeId: id,
        changes: maskAuditChanges(
          listChanges(toAuditSnapshot(employee, readPersonalDetails(employee, this.cipher)), null),
        ),
      });
    });
  }

  /** Admin invites the employee to an account at the profile's work email. */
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
    // Admin sees only name, work email and account.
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
   * their accounts (NFR-20). Running it twice gives the same result.
   */
  async deleteExpiredEmployees(today: string = getToday()): Promise<number> {
    const ids = await this.listExpiredEmployeeIds(today);
    if (ids.length === 0) {
      return 0;
    }
    await this.administration.deleteForEmployees(ids);
    // Files first: if this fails, the rows stay and the next run tries again (AC-4.08).
    await this.documents.deleteFilesOf(ids);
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

  /** Resigned employees whose data the clean-up job deletes today. */
  async listExpiredEmployeeIds(today: string = getToday()): Promise<string[]> {
    const cutoff = parseDay(subtractYears(today, RESIGNED_RETENTION_YEARS));
    const expired = await this.prisma.employee.findMany({
      where: { status: EmployeeStatus.RESIGNED, lastWorkingDay: { lt: cutoff } },
      select: { id: true },
    });
    return expired.map(({ id }) => id);
  }

  /**
   * Steps 2 and 3 of the national ID check (DESIGN): when the number, the date of birth or the
   * gender changes, the number must fit them, and no other employee may have it.
   */
  async checkNationalId(
    employeeId: string,
    before: PersonalDetails,
    after: PersonalDetails,
  ): Promise<void> {
    const touched =
      before.nationalIdNumber !== after.nationalIdNumber ||
      before.dateOfBirth !== after.dateOfBirth ||
      before.gender !== after.gender;
    if (touched) {
      checkNationalIdFits(after);
    }
    if (before.nationalIdNumber !== after.nationalIdNumber) {
      await this.refuseTakenNationalId(after.nationalIdNumber, employeeId);
    }
  }

  private async refuseTakenNationalId(number: string | null, exceptId: string | null) {
    if (number === null) {
      return;
    }
    const holder = await this.prisma.employee.findUnique({
      where: { nationalIdIndex: this.cipher.computeBlindIndex(number) },
      select: { id: true },
    });
    if (holder !== null && holder.id !== exceptId) {
      throw new BusinessException(
        EmployeesErrorCode.NATIONAL_ID_TAKEN,
        'Another employee has this national ID number',
      );
    }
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

  /** Unique values give 409; a department, position or shift that does not exist gives 404. */
  private readonly rethrowWriteError = (error: unknown): never => {
    // Another save took the number between the check and the write.
    if (isUniqueViolationOn(error, 'national_id_index')) {
      throw new BusinessException(
        EmployeesErrorCode.NATIONAL_ID_TAKEN,
        'Another employee has this national ID number',
      );
    }
    if (isUniqueViolation(error)) {
      throw new ConflictException('The employee code or work email is taken');
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      throw new NotFoundException('No such department, position or shift');
    }
    throw error;
  };
}
