import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Approver, canEdit, canResign, isSelfApproval } from '@api/common/auth/approver';
import { findAccountId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { ROLES } from '@api/common/auth/role';
import {
  AuditLogService,
  type AuditValue,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { summarizeContracts } from '@api/common/contracts/contract-terms';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, formatOptionalDay, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { Employee } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, EmployeeStatus } from '@api/generated/prisma/enums';
import { AdministrationService } from '@api/modules/administration/administration.service';
import type { UserAccountDto } from '@api/modules/administration/dto/user-account.dto';
import type {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  InviteEmployeeDto,
  UpdateEmployeeDto,
} from './dto/employee.dto';
import { EmployeesErrorCode } from './employees.errors';
import {
  isForeignKeyViolation,
  isUniqueViolation,
  isUniqueViolationOn,
} from '@api/common/database/prisma-errors';
import { EmployeeDocumentService } from './employee-document.service';
import { ShiftAssignmentService } from './shift-assignment.service';
import {
  type PersonalDetails,
  checkNationalIdFits,
  maskAuditChanges,
  pickPersonalDetails,
  readPersonalDetails,
  toEmployeeColumns,
} from '@api/modules/employees/helpers/personal-details';
import {
  type ContractHistory,
  checkContractHistory,
} from '@api/modules/employees/helpers/contract-history';
import { type EmployeeWithDetails, EmployeesQueries } from './employees.queries';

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

/** Admin never sees these values; `maskAuditChanges` masks the numbers. */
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
    priorDefiniteTerms: employee.priorDefiniteTerms,
    status: employee.status,
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
  };
}

@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
    private readonly cipher: ColumnCipher,
    private readonly documents: EmployeeDocumentService,
    private readonly shifts: ShiftAssignmentService,
    private readonly employeesQueries: EmployeesQueries,
  ) {}

  async getEmployee(id: string, actor: CurrentUser): Promise<EmployeeDto> {
    const employee = await this.employeesQueries.getEmployee(id, actor);
    const { account, canEdit: isEditable } = employee;
    return {
      ...employee,
      canResendInvitation:
        account !== null &&
        isEditable &&
        (await this.administration.isInvitationPending(account.id)),
    };
  }

  async createEmployee(input: CreateEmployeeDto, actor: CurrentUser): Promise<EmployeeDto> {
    if (await this.employeesQueries.isLoginEmailTaken(input.workEmail)) {
      throw new ConflictException('An account already uses this email');
    }
    const details = { ...NO_PERSONAL_DETAILS, ...pickPersonalDetails(input) };
    checkNationalIdFits(details);
    await this.employeesQueries.refuseTakenNationalId(details.nationalIdNumber, null);
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      const employee = await this.prisma.transaction(async () => {
        const created = await this.prisma.employee.create({
          data: {
            code: input.code,
            fullName: input.fullName,
            workEmail: input.workEmail,
            ...toEmployeeColumns(details, this.cipher),
            departmentId: input.departmentId,
            positionId: input.positionId,
            startDate: parseDay(input.startDate),
          },
        });
        await this.shifts.assignFirstShift(created, input.shiftId, actorAccountId);
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.EMPLOYEE,
          entityId: created.id,
          employeeId: created.id,
          changes: maskAuditChanges(listChanges(null, toAuditSnapshot(created, details))),
        });
        return created;
      });
      return await this.getEmployee(employee.id, actor);
    } catch (error) {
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
      if (isForeignKeyViolation(error)) {
        throw new NotFoundException('No such department, position or shift');
      }
      throw error;
    }
  }

  /** HR edits a profile, not their own; a new work email becomes the login email too. */
  async updateEmployee(
    id: string,
    input: UpdateEmployeeDto,
    actor: CurrentUser,
  ): Promise<EmployeeDto> {
    const before = await this.employeesQueries.findEmployee(id);
    await this.refuseNotAllowed(id, actor, canEdit);
    const detailsBefore = readPersonalDetails(before, this.cipher);
    const change = pickPersonalDetails(input);
    const detailsAfter = { ...detailsBefore, ...change };
    await this.employeesQueries.checkNationalId(id, detailsBefore, detailsAfter);
    const { startDate, officialStartDate, priorDefiniteTerms } = this.changeHistory(before, input);
    const actorAccountId = await findAccountId(this.prisma, actor);
    if (input.workEmail !== undefined && input.workEmail !== before.workEmail) {
      if (await this.employeesQueries.isLoginEmailTaken(input.workEmail, id)) {
        throw new ConflictException('An account already uses this email');
      }
      await this.administration.changeEmailForEmployee(id, input.workEmail, actorAccountId);
    }
    try {
      const employee = await this.prisma.transaction(async () => {
        const updated = await this.prisma.employee.update({
          where: { id },
          data: {
            code: input.code,
            fullName: input.fullName,
            workEmail: input.workEmail,
            ...toEmployeeColumns(change, this.cipher),
            departmentId: input.departmentId,
            positionId: input.positionId,
            startDate: parseDay(startDate),
            officialStartDate: officialStartDate === null ? null : parseDay(officialStartDate),
            priorDefiniteTerms,
          },
        });
        await this.auditLog.record({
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
      });
      return await this.getEmployee(employee.id, actor);
    } catch (error) {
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
      if (isForeignKeyViolation(error)) {
        throw new NotFoundException('No such department, position or shift');
      }
      throw error;
    }
  }

  async resignEmployee(
    id: string,
    lastWorkingDay: string,
    actor: CurrentUser,
  ): Promise<EmployeeDto> {
    const before = await this.employeesQueries.findEmployee(id);
    await this.refuseNotAllowed(id, actor, canResign);
    if (before.status === EmployeeStatus.RESIGNED) {
      throw new BusinessException(EmployeesErrorCode.RESIGNED, 'The employee has resigned');
    }
    const actorAccountId = await findAccountId(this.prisma, actor);
    await this.administration.closeForEmployee(id, actorAccountId);
    const employee = await this.prisma.transaction(async () => {
      const updated = await this.prisma.employee.update({
        where: { id },
        data: { status: EmployeeStatus.RESIGNED, lastWorkingDay: parseDay(lastWorkingDay) },
      });
      await this.auditLog.record({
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
    return this.getEmployee(employee.id, actor);
  }

  async deleteEmployee(id: string, actor: CurrentUser): Promise<void> {
    const employee = await this.employeesQueries.findEmployee(id);
    const accounts = await this.employeesQueries.findAccounts([id]);
    if (accounts.has(id)) {
      throw new BusinessException(
        EmployeesErrorCode.HAS_ACCOUNT,
        'A profile with an account cannot be deleted',
      );
    }
    const actorAccountId = await findAccountId(this.prisma, actor);
    // Files first: if this fails, the profile stays and the delete can be tried again.
    await this.documents.deleteAllFilesOfEmployees([id]);
    await this.prisma.transaction(async () => {
      await this.prisma.employee.delete({ where: { id } });
      await this.auditLog.record({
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

  async inviteEmployee(
    id: string,
    input: InviteEmployeeDto,
    actor: CurrentUser,
  ): Promise<EmployeeListItemDto> {
    if (actor.role !== ROLES.ADMIN && input.role !== ROLES.EMPLOYEE) {
      throw new ForbiddenException('Only Admin invites an HR user or a Manager');
    }
    const employee = await this.employeesQueries.findEmployee(id);
    if (employee.status === EmployeeStatus.RESIGNED) {
      throw new BusinessException(EmployeesErrorCode.RESIGNED, 'The employee has resigned');
    }
    if ((await this.employeesQueries.findAccounts([id])).has(id)) {
      throw new ConflictException('The employee already has an account');
    }
    await this.administration.invite(
      { email: employee.workEmail, role: input.role, language: input.language, employeeId: id },
      actor,
    );
    const accounts = await this.employeesQueries.findAccounts([id]);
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

  async resendInvitation(id: string, actor: CurrentUser): Promise<UserAccountDto> {
    const account = (await this.employeesQueries.findAccounts([id])).get(id);
    if (account === undefined) {
      throw new NotFoundException('The employee has no account');
    }
    await this.refuseNotAllowed(id, actor, canEdit);
    return this.administration.resendInvitation(account.id, actor);
  }

  async deleteExpiredEmployees(today: string = getToday()): Promise<number> {
    const ids = await this.employeesQueries.listExpiredEmployeeIds(today);
    if (ids.length === 0) {
      return 0;
    }
    await this.administration.deleteForEmployees(ids);
    // Files first: if this fails, the rows stay and the next run tries again.
    await this.documents.deleteAllFilesOfEmployees(ids);
    await this.prisma.transaction(async () => {
      await this.prisma.employee.deleteMany({ where: { id: { in: ids } } });
      await this.auditLog.recordMany(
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

  private changeHistory(employee: EmployeeWithDetails, input: UpdateEmployeeDto): ContractHistory {
    const before: ContractHistory = {
      startDate: formatDay(employee.startDate),
      officialStartDate: formatOptionalDay(employee.officialStartDate),
      priorDefiniteTerms: employee.priorDefiniteTerms,
    };
    const after: ContractHistory = {
      startDate: input.startDate ?? before.startDate,
      officialStartDate:
        input.officialStartDate === undefined ? before.officialStartDate : input.officialStartDate,
      priorDefiniteTerms: input.priorDefiniteTerms ?? before.priorDefiniteTerms,
    };
    checkContractHistory(before, after, {
      needsFirstContract: summarizeContracts(employee, employee.contracts).needsFirstContract,
      firstContractStart: formatOptionalDay(employee.contracts.at(0)?.startDate ?? null),
    });
    return after;
  }

  private async refuseNotAllowed(
    id: string,
    actor: CurrentUser,
    isAllowed: (approver: Approver, employeeId: string) => boolean,
  ): Promise<void> {
    const approver = await getApprover(this.prisma, actor);
    if (!isAllowed(approver, id)) {
      throw new BusinessException(
        isSelfApproval(approver, id)
          ? EmployeesErrorCode.OWN_PROFILE
          : EmployeesErrorCode.NOT_EDITABLE,
        'The data of this person is not changed directly by you',
      );
    }
  }
}
