import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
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
import { type SortColumns, buildOrderBy, sortItems } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type { Department, Employee, Position } from '@api/generated/prisma/client';
import { ContractType, EmployeeStatus, type Gender } from '@api/generated/prisma/enums';
import {
  type EmployeeAccount,
  canApprove,
  isSelfApproval,
} from '@api/modules/administration/administration.queries';
import { listBirthdays } from './helpers/birthday';
import type {
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeSortField,
  ListEmployeesQueryDto,
  OwnProfileDto,
} from './dto/employee.dto';
import { AccountFilter } from './dto/employee.dto';
import { EmployeesErrorCode } from './employees.errors';
import {
  type PersonalDetails,
  checkNationalIdFits,
  readPersonalDetails,
} from '@api/modules/employees/helpers/personal-details';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';

export const RESIGNED_RETENTION_YEARS = 5;

export type EmployeeWithUnits = Employee & {
  department: Pick<Department, 'name'>;
  position: Pick<Position, 'name'>;
};

export const UNIT_NAMES = {
  department: { select: { name: true } },
  position: { select: { name: true } },
} as const;

const HR_SEARCH_COLUMNS = ['full_name', 'code', 'work_email'] as const;
const ADMIN_SEARCH_COLUMNS = ['full_name', 'work_email'] as const;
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
  if (!isSortVisible || query.departmentId !== undefined || query.positionId !== undefined) {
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
    // The same rule as ShiftAssignmentService.assign.
    canChangeShift: employee.status !== EmployeeStatus.RESIGNED && canApproveEmployee,
  };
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
export class EmployeesQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly administrationQueries: AdministrationQueries,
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
    const isHr = user.role === Role.HR;
    const searchColumns = isHr ? HR_SEARCH_COLUMNS : ADMIN_SEARCH_COLUMNS;
    const accounts = await this.administrationQueries.listEmployeeAccounts();
    const where: Prisma.EmployeeWhereInput = {
      status: { in: query.status },
      departmentId: { in: query.departmentId },
      positionId: { in: query.positionId },
      AND: getAccountFilter(query, accounts),
      id:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'employees', searchColumns, query.q) },
    };
    const { employees, total } = await this.listPage(where, query, accounts);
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

  findIdsByPerson(text: string): Promise<string[]> {
    return findIdsByText(this.prisma, 'employees', ['full_name', 'code'], text);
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
      this.administrationQueries.findByEmployeeIds([id]),
      this.administrationQueries.getApprover(user),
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
    const id = await this.administrationQueries.getEmployeeIdOf(user);
    if (id === null) {
      throw new NotFoundException('You have no employee profile');
    }
    const [employee, accounts, approver] = await Promise.all([
      this.findEmployee(id),
      this.administrationQueries.findByEmployeeIds([id]),
      this.administrationQueries.getApprover(user),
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

  async refuseTakenNationalId(number: string | null, exceptId: string | null) {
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

  async findEmployee(id: string): Promise<EmployeeWithUnits> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: UNIT_NAMES,
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return employee;
  }

  /** The profile as HR sees it after a change. */
  async getForHr(id: string): Promise<EmployeeDto> {
    const [employee, accounts] = await Promise.all([
      this.findEmployee(id),
      this.administrationQueries.findByEmployeeIds([id]),
    ]);
    return toEmployeeDto(
      employee,
      readPersonalDetails(employee, this.cipher),
      accounts.get(id),
      false,
    );
  }
}
