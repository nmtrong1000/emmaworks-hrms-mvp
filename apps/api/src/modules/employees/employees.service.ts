import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import {
  AuditLogService,
  type AuditValue,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import {
  formatDay,
  formatOptionalDay,
  getToday,
  parseDay,
  subtractYears,
} from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import {
  type PersonSearchField,
  type SortColumns,
  buildOrderBy,
  getSearchFields,
  sortItems,
} from '@api/common/http/list-query';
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
import { listBirthdays } from './helpers/birthday';
import type {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeSearchField,
  EmployeeSortField,
  InviteEmployeeDto,
  ListEmployeesQueryDto,
  OwnProfileDto,
  UpdateEmployeeDto,
} from './dto/employee.dto';
import { AccountFilter } from './dto/employee.dto';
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

export const RESIGNED_RETENTION_YEARS = 5;

export type EmployeeWithUnits = Employee & {
  department: Pick<Department, 'name'>;
  position: Pick<Position, 'name'>;
};

export const UNIT_NAMES = {
  department: { select: { name: true } },
  position: { select: { name: true } },
} as const;

const SEARCH_COLUMNS = { fullName: 'full_name', code: 'code', workEmail: 'work_email' } as const;
const PERSON_SEARCH_COLUMNS = { employeeName: 'full_name', employeeCode: 'code' } as const;

const ADMIN_SEARCH_FIELDS: readonly EmployeeSearchField[] = ['fullName', 'workEmail'];
const ADMIN_SORT_FIELDS: readonly EmployeeSortField[] = ['fullName', 'workEmail', 'accountStatus'];

type DatabaseSortField = Exclude<EmployeeSortField, 'accountStatus'>;
const SORT_COLUMNS: SortColumns<DatabaseSortField, Prisma.EmployeeOrderByWithRelationInput> = {
  fullName: (direction) => ({ fullName: direction }),
  code: (direction) => ({ code: direction }),
  workEmail: (direction) => ({ workEmail: direction }),
  departmentName: (direction) => ({ department: { name: direction } }),
  positionName: (direction) => ({ position: { name: direction } }),
  status: (direction) => ({ status: direction }),
};
const DEFAULT_ORDER: readonly Prisma.EmployeeOrderByWithRelationInput[] = [
  { fullName: 'asc' },
  { code: 'asc' },
];

const ACCOUNT_STATUSES = Object.values(AccountFilter);

/**
 * Admin sees no code, department or position, so the order, the search and the filters may not tell.
 * The status filter stays: the list of people to invite leaves out those who have resigned.
 */
function refuseHiddenFields(query: ListEmployeesQueryDto): void {
  const isSortVisible =
    query.sort === undefined ||
    ADMIN_SORT_FIELDS.some((field) => query.sort === field || query.sort === `-${field}`);
  const isSearchVisible =
    query.searchField === undefined || ADMIN_SEARCH_FIELDS.includes(query.searchField);
  if (
    !isSortVisible ||
    !isSearchVisible ||
    query.departmentId !== undefined ||
    query.positionId !== undefined
  ) {
    throw new ForbiddenException('Admin does not see this field');
  }
}

/** The ids with and without an account that the filters leave. */
function getAccountFilter(
  query: ListEmployeesQueryDto,
  accounts: ReadonlyMap<string, EmployeeAccount>,
): Prisma.EmployeeWhereInput[] {
  const linked = [...accounts.keys()];
  const filters: Prisma.EmployeeWhereInput[] = [];
  if (query.hasAccount !== undefined) {
    filters.push({ id: query.hasAccount ? { in: linked } : { notIn: linked } });
  }
  const { accountStatus } = query;
  if (accountStatus !== undefined) {
    const matching = linked.filter((id) => {
      const status = accounts.get(id)?.status;
      return status !== undefined && accountStatus.includes(status);
    });
    filters.push({
      OR: [
        { id: { in: matching } },
        ...(accountStatus.includes(AccountFilter.NONE) ? [{ id: { notIn: linked } }] : []),
      ],
    });
  }
  return filters;
}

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

/** Where a list of requests is searched. Every own request has the same name, so it says nothing. */
export function getRequestSearch(
  query: { readonly searchField?: PersonSearchField | 'reason' },
  own: boolean,
): { readonly people: readonly PersonSearchField[]; readonly inReason: boolean } {
  switch (query.searchField) {
    case undefined:
      return { people: own ? [] : ['employeeName', 'employeeCode'], inReason: true };
    case 'reason':
      return { people: [], inReason: true };
    default:
      return { people: [query.searchField], inReason: false };
  }
}

export interface EmployeeBirthday {
  readonly date: string;
  readonly employeeName: string;
}

export interface LeaveProfile {
  readonly id: string;
  readonly code: string;
  readonly fullName: string;
  readonly status: EmployeeStatus;
  readonly contractType: ContractType;
  readonly gender: Gender | null;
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

  async findLeaveProfile(id: string): Promise<LeaveProfile | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: LEAVE_PROFILE_FIELDS,
    });
    return employee === null ? null : toLeaveProfile(employee);
  }

  async findNames(ids: readonly string[]): Promise<Map<string, string>> {
    const employees = await this.prisma.employee.findMany({
      where: { id: { in: [...ids] } },
      select: { id: true, fullName: true },
    });
    return new Map(employees.map(({ id, fullName }) => [id, fullName]));
  }

  async listActiveBirthdays(from: string, to: string): Promise<EmployeeBirthday[]> {
    const employees = await this.prisma.employee.findMany({
      where: { status: EmployeeStatus.ACTIVE, dateOfBirth: { not: null } },
      select: { fullName: true, dateOfBirth: true },
      orderBy: { fullName: 'asc' },
    });
    return employees
      .flatMap(({ fullName, dateOfBirth }) =>
        dateOfBirth === null
          ? []
          : listBirthdays(formatDay(dateOfBirth), from, to).map((date) => ({
              date,
              employeeName: fullName,
            })),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  async listLeaveProfiles(status: EmployeeStatus): Promise<LeaveProfile[]> {
    const employees = await this.prisma.employee.findMany({
      where: { status },
      select: LEAVE_PROFILE_FIELDS,
      orderBy: { code: 'asc' },
    });
    return employees.map(toLeaveProfile);
  }

  async listEmployees(
    query: ListEmployeesQueryDto,
    user: CurrentUser,
  ): Promise<Paged<EmployeeListItemDto>> {
    if (user.role !== Role.HR) {
      refuseHiddenFields(query);
    }
    const accounts = await this.administration.listEmployeeAccounts();
    const where: Prisma.EmployeeWhereInput = {
      status: { in: query.status },
      departmentId: { in: query.departmentId },
      positionId: { in: query.positionId },
      AND: getAccountFilter(query, accounts),
      id: query.q === undefined ? undefined : { in: await this.search(query, query.q, user) },
    };
    const { employees, total } = await this.listPage(where, query, accounts);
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

  async findIdsByPerson(text: string, fields: readonly PersonSearchField[]): Promise<string[]> {
    return fields.length === 0
      ? []
      : findIdsByText(
          this.prisma,
          'employees',
          fields.map((field) => PERSON_SEARCH_COLUMNS[field]),
          text,
        );
  }

  private search(query: ListEmployeesQueryDto, text: string, user: CurrentUser): Promise<string[]> {
    const fields = getSearchFields(
      query,
      user.role === Role.HR ? (['fullName', 'code', 'workEmail'] as const) : ADMIN_SEARCH_FIELDS,
    );
    return findIdsByText(
      this.prisma,
      'employees',
      fields.map((field) => SEARCH_COLUMNS[field]),
      text,
    );
  }

  private async listPage(
    where: Prisma.EmployeeWhereInput,
    query: ListEmployeesQueryDto,
    accounts: ReadonlyMap<string, EmployeeAccount>,
  ): Promise<{ readonly employees: readonly EmployeeWithUnits[]; readonly total: number }> {
    const { sort } = query;
    if (sort === 'accountStatus' || sort === '-accountStatus') {
      const employees = await this.prisma.employee.findMany({
        where,
        orderBy: [...DEFAULT_ORDER],
        include: UNIT_NAMES,
      });
      const sorted = sortItems(employees, sort, {
        accountStatus: ({ id }) =>
          ACCOUNT_STATUSES.indexOf(accounts.get(id)?.status ?? AccountFilter.NONE),
      });
      const page = Paged.slice(sorted, query);
      return { employees: page.items, total: page.total };
    }
    const [employees, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        orderBy: buildOrderBy(sort, SORT_COLUMNS, DEFAULT_ORDER),
        include: UNIT_NAMES,
        ...getPageWindow(query),
      }),
      this.prisma.employee.count({ where }),
    ]);
    return { employees, total };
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

  async deleteExpiredEmployees(today: string = getToday()): Promise<number> {
    const ids = await this.listExpiredEmployeeIds(today);
    if (ids.length === 0) {
      return 0;
    }
    await this.administration.deleteForEmployees(ids);
    // Files first: if this fails, the rows stay and the next run tries again.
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

  async listExpiredEmployeeIds(today: string = getToday()): Promise<string[]> {
    const cutoff = parseDay(subtractYears(today, RESIGNED_RETENTION_YEARS));
    const expired = await this.prisma.employee.findMany({
      where: { status: EmployeeStatus.RESIGNED, lastWorkingDay: { lt: cutoff } },
      select: { id: true },
    });
    return expired.map(({ id }) => id);
  }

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
