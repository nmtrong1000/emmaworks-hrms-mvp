import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { type Approver, canEdit, canResign, isSelfApproval } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { type Role, hasHrPermissions } from '@api/common/auth/role';
import { CONTRACT_SUMMARY_FIELDS, summarizeContracts } from '@api/common/contracts/contract-terms';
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
import type { Contract, Department, Employee, Position } from '@api/generated/prisma/client';
import { type AccountStatus, EmployeeStatus } from '@api/generated/prisma/enums';
import type {
  EmployeeDto,
  EmployeeListItemDto,
  EmployeeSortField,
  ListEmployeesQueryDto,
} from './dto/employee.dto';
import { AccountFilter } from './dto/employee.dto';
import { EmployeesErrorCode } from './employees.errors';
import {
  type PersonalDetails,
  type ProfileChange,
  checkNationalIdFits,
  readPersonalDetails,
} from '@api/modules/employees/helpers/personal-details';

export const RESIGNED_RETENTION_YEARS = 5;

export type EmployeeWithDetails = Employee & {
  contracts: Pick<Contract, 'type' | 'startDate'>[];
} & EmployeeWithUnits;

type EmployeeWithUnits = Employee & {
  department: Pick<Department, 'name'>;
  position: Pick<Position, 'name'>;
};

const UNIT_NAMES = {
  department: { select: { name: true } },
  position: { select: { name: true } },
} as const;

const EMPLOYEE_DETAILS = {
  ...UNIT_NAMES,
  contracts: { select: CONTRACT_SUMMARY_FIELDS, orderBy: { startDate: 'asc' } },
} as const satisfies Prisma.EmployeeInclude;

export interface EmployeeAccount {
  readonly id: string;
  readonly role: Role;
  readonly status: AccountStatus;
}

const ACCOUNT_OF_EMPLOYEE = { id: true, role: true, status: true, employeeId: true } as const;

function toAccountsByEmployee(
  accounts: readonly Prisma.UserAccountGetPayload<{ select: typeof ACCOUNT_OF_EMPLOYEE }>[],
): Map<string, EmployeeAccount> {
  return new Map(
    accounts.flatMap(({ employeeId, ...account }) =>
      employeeId === null ? [] : [[employeeId, account]],
    ),
  );
}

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

/** Whether an invitation is still open is known by Cognito, not by the database. */
export type StoredEmployee = Omit<EmployeeDto, 'canResendInvitation'>;

export function toEmployeeDto(
  employee: EmployeeWithDetails,
  details: PersonalDetails,
  account: EmployeeAccount | undefined,
  approver: Approver,
): StoredEmployee {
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
    ...summarizeContracts(employee, employee.contracts),
    priorDefiniteTerms: employee.priorDefiniteTerms,
    status: employee.status,
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
    account: account ?? null,
    isOwnProfile: isSelfApproval(approver, employee.id),
    canEdit: canEdit(approver, employee.id),
    canResign: employee.status === EmployeeStatus.ACTIVE && canResign(approver, employee.id),
  };
}

@Injectable()
export class EmployeesQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
  ) {}

  async listEmployees(
    query: ListEmployeesQueryDto,
    user: CurrentUser,
  ): Promise<Paged<EmployeeListItemDto>> {
    if (!hasHrPermissions(user.role)) {
      refuseHiddenFields(query);
    }
    const isHr = hasHrPermissions(user.role);
    const searchColumns = isHr ? HR_SEARCH_COLUMNS : ADMIN_SEARCH_COLUMNS;
    const accounts = await this.findAccounts();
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

  /** The accounts by employee; of every employee when no ids are given. */
  async findAccounts(employeeIds?: readonly string[]): Promise<Map<string, EmployeeAccount>> {
    const accounts = await this.prisma.userAccount.findMany({
      where: { employeeId: employeeIds === undefined ? { not: null } : { in: [...employeeIds] } },
      select: ACCOUNT_OF_EMPLOYEE,
    });
    return toAccountsByEmployee(accounts);
  }

  /** Whether an account of someone else logs in with the email. */
  async isLoginEmailTaken(email: string, exceptEmployeeId?: string): Promise<boolean> {
    const account = await this.prisma.userAccount.findUnique({
      where: { email: email.trim().toLowerCase() },
      select: { employeeId: true },
    });
    return (
      account !== null &&
      (exceptEmployeeId === undefined || account.employeeId !== exceptEmployeeId)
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

  async getEmployee(id: string, user: CurrentUser): Promise<StoredEmployee> {
    const [employee, accounts, approver] = await Promise.all([
      this.findEmployee(id),
      this.findAccounts([id]),
      getApprover(this.prisma, user),
    ]);
    return toEmployeeDto(
      employee,
      readPersonalDetails(employee, this.cipher),
      accounts.get(id),
      approver,
    );
  }

  /** The logged-in user's own profile; 404 for Admin, who has none. */
  async getOwnProfile(user: CurrentUser): Promise<EmployeeDto> {
    const id = await findOwnEmployeeId(this.prisma, user);
    if (id === null) {
      throw new NotFoundException('You have no employee profile');
    }
    const [employee, accounts, approver] = await Promise.all([
      this.findEmployee(id),
      this.findAccounts([id]),
      getApprover(this.prisma, user),
    ]);
    const profile = toEmployeeDto(
      employee,
      readPersonalDetails(employee, this.cipher),
      accounts.get(id),
      approver,
    );
    return { ...profile, canResendInvitation: false };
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

  /** Refuses a code or email of someone else, and a department, position or shift that is gone. */
  async checkWorkFields(employeeId: string, change: ProfileChange): Promise<void> {
    const { code, workEmail, departmentId, positionId, shiftId } = change;
    const [codeHolder, emailHolder, isEmailTaken, department, position, shift] = await Promise.all([
      code === undefined ? null : this.prisma.employee.findUnique({ where: { code } }),
      workEmail === undefined ? null : this.prisma.employee.findUnique({ where: { workEmail } }),
      workEmail !== undefined && this.isLoginEmailTaken(workEmail, employeeId),
      departmentId && this.prisma.department.findUnique({ where: { id: departmentId } }),
      positionId && this.prisma.position.findUnique({ where: { id: positionId } }),
      shiftId && this.prisma.shift.findUnique({ where: { id: shiftId } }),
    ]);
    const isTaken = [codeHolder, emailHolder].some(
      (holder) => holder !== null && holder.id !== employeeId,
    );
    if (isTaken || isEmailTaken) {
      throw new ConflictException('The employee code or work email is taken');
    }
    if (department === null || position === null || (shiftId && shift === null)) {
      throw new NotFoundException('No such department, position or shift');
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

  async findEmployee(id: string): Promise<EmployeeWithDetails> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: EMPLOYEE_DETAILS,
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return employee;
  }
}
