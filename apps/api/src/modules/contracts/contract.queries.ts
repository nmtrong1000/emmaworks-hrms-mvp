import { Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, canEdit, isSelfApproval } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  VERSION_DETAILS,
  getEffectiveEnd,
  getSignedCopyKey,
  readContractTerms,
} from '@api/common/contracts/contract-terms';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import {
  CalendarDayType,
  buildOverlapFilter,
  toCalendarDays,
} from '@api/common/datetime/calendar-day';
import { formatDay, formatOptionalDay, getToday } from '@api/common/datetime/date';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import type { AllowanceType, Prisma } from '@api/generated/prisma/client';
import { EmployeeStatus } from '@api/generated/prisma/enums';
import {
  type ContractAppendixDto,
  type ContractDto,
  type ContractEmployeeDto,
  type ContractEmployeeSortField,
  type ContractListItemDto,
  type ContractSignedCopyDto,
  type ContractSortField,
  ContractStatus,
  type ListContractEmployeesQueryDto,
  type ListContractsQueryDto,
  type ListOwnContractsQueryDto,
  type NextContractNumberDto,
  type SignedCopyDownloadLinkDto,
} from './dto/contract.dto';

/** A contract, or one of its appendices. */
export interface ContractPaper {
  readonly contractId: string;
  readonly appendixId: string | null;
}

const WITH_CONTRACTS = {
  contracts: {
    include: { versions: { include: VERSION_DETAILS, orderBy: { effectiveFrom: 'asc' } } },
    orderBy: { startDate: 'asc' },
  },
} as const satisfies Prisma.EmployeeInclude;

/** The contracts from the oldest, their versions from the contract itself to the last appendix. */
export type EmployeeWithContracts = Prisma.EmployeeGetPayload<{ include: typeof WITH_CONTRACTS }>;
export type ContractWithVersions = EmployeeWithContracts['contracts'][number];
export type VersionWithAllowances = ContractWithVersions['versions'][number];

const LIST_FIELDS = {
  id: true,
  code: true,
  fullName: true,
  lastWorkingDay: true,
  contracts: {
    select: {
      id: true,
      number: true,
      type: true,
      startDate: true,
      endDate: true,
      versions: { where: { sequence: 0 }, select: { signedCopyFileId: true } },
    },
    orderBy: { startDate: 'asc' },
  },
} as const satisfies Prisma.EmployeeSelect;

const SORT_READERS: SortReaders<ContractSortField, Pick<ContractListItemDto, ContractSortField>> = {
  startDate: ({ startDate }) => startDate,
  number: ({ number }) => number,
  type: ({ type }) => type,
};

const EMPLOYEE_SORT_READERS: SortReaders<ContractEmployeeSortField, ContractEmployeeDto> = {
  fullName: ({ fullName }) => fullName,
  endDate: ({ latestContract }) => latestContract?.effectiveEndDate ?? null,
};

/** Without a contract first, then the contract that ends first, without an end last. */
function compareNeed(a: ContractEmployeeDto, b: ContractEmployeeDto): number {
  const [first, second] = [a, b].map(({ latestContract }) =>
    latestContract === null ? '' : (latestContract.effectiveEndDate ?? '9999-12-31'),
  );
  return first.localeCompare(second) || a.fullName.localeCompare(b.fullName, 'vi');
}

export function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

export function getContractVersion(contract: ContractWithVersions): VersionWithAllowances {
  const version = contract.versions.find(({ sequence }) => sequence === 0);
  if (version === undefined) {
    throw new Error(`Contract ${contract.id} has no terms`);
  }
  return version;
}

function toSignedCopyDto(version: VersionWithAllowances): ContractSignedCopyDto | null {
  const { signedCopyFileName, signedCopySizeBytes, signedCopyUploadedAt } = version;
  return signedCopyFileName === null ||
    signedCopySizeBytes === null ||
    signedCopyUploadedAt === null
    ? null
    : {
        fileName: signedCopyFileName,
        sizeBytes: signedCopySizeBytes,
        uploadedAt: signedCopyUploadedAt.toISOString(),
      };
}

function getStatus(startDate: string, end: string | null, today: string): ContractStatus {
  if (end !== null && end < today) {
    return ContractStatus.ENDED;
  }
  return startDate > today ? ContractStatus.UPCOMING : ContractStatus.IN_EFFECT;
}

@Injectable()
export class ContractQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly files: FileService,
  ) {}

  /** The status and the end are worked out from all contracts of an employee, so not in SQL. */
  async list(query: ListContractsQueryDto): Promise<Paged<ContractListItemDto>> {
    const { employeeId, type, status } = query;
    const [employees, matches] = await Promise.all([
      this.prisma.employee.findMany({
        where: { id: employeeId, contracts: { some: {} } },
        select: LIST_FIELDS,
      }),
      query.q === undefined ? null : this.findIdsBySearch(query.q),
    ]);
    const today = getToday();
    const items = employees
      .flatMap(({ contracts, ...employee }) =>
        contracts.map((contract, index): ContractListItemDto => {
          const startDate = formatDay(contract.startDate);
          const end = getEffectiveEnd(
            contract,
            contracts[index + 1],
            formatOptionalDay(employee.lastWorkingDay),
          );
          return {
            id: contract.id,
            employeeId: employee.id,
            employeeCode: employee.code,
            employeeName: employee.fullName,
            number: contract.number,
            type: contract.type,
            startDate,
            effectiveEndDate: end,
            status: getStatus(startDate, end, today),
            isSigned: contract.versions.some(({ signedCopyFileId }) => signedCopyFileId !== null),
          };
        }),
      )
      .filter(
        (item) =>
          (type === undefined || type.includes(item.type)) &&
          (status === undefined || status.includes(item.status)) &&
          (matches === null || matches.has(item.employeeId) || matches.has(item.id)),
      )
      .sort((a, b) => b.startDate.localeCompare(a.startDate) || a.id.localeCompare(b.id));
    return Paged.slice(sortItems(items, query.sort, SORT_READERS), query);
  }

  async listEmployees(
    query: ListContractEmployeesQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ContractEmployeeDto>> {
    const [employees, approver, matches] = await Promise.all([
      this.prisma.employee.findMany({
        where: { status: EmployeeStatus.ACTIVE },
        select: {
          ...LIST_FIELDS,
          department: { select: { name: true } },
          position: { select: { name: true } },
        },
      }),
      getApprover(this.prisma, user),
      query.q === undefined
        ? null
        : findIdsByText(this.prisma, 'employees', ['full_name', 'code'], query.q),
    ]);
    const today = getToday();
    const items = employees
      .filter(
        ({ id }) =>
          (canEdit(approver, id) || isSelfApproval(approver, id)) &&
          (matches === null || matches.includes(id)),
      )
      .map(({ contracts, department, position, ...employee }): ContractEmployeeDto => {
        const latest = contracts.at(-1);
        const end =
          latest === undefined
            ? null
            : getEffectiveEnd(latest, undefined, formatOptionalDay(employee.lastWorkingDay));
        return {
          id: employee.id,
          code: employee.code,
          fullName: employee.fullName,
          departmentName: department.name,
          positionName: position.name,
          isOwn: isSelfApproval(approver, employee.id),
          latestContract:
            latest === undefined
              ? null
              : {
                  number: latest.number,
                  type: latest.type,
                  effectiveEndDate: end,
                  status: getStatus(formatDay(latest.startDate), end, today),
                },
        };
      })
      .sort(compareNeed);
    return Paged.slice(sortItems(items, query.sort, EMPLOYEE_SORT_READERS), query);
  }

  async listOwn(query: ListOwnContractsQueryDto, user: CurrentUser): Promise<Paged<ContractDto>> {
    const employee = await this.findEmployee(await this.requireOwnEmployeeId(user));
    return this.toPage(employee, await getApprover(this.prisma, user), query);
  }

  async getContract(id: string, user: CurrentUser): Promise<ContractDto> {
    return this.findDto(id, await this.getEmployeeIdOf(id), user);
  }

  async getOwnContract(id: string, user: CurrentUser): Promise<ContractDto> {
    return this.findDto(id, await this.requireOwnEmployeeId(user), user);
  }

  /** One sequence a year for all types; a number of another form is not counted. */
  async getNextNumber(year: number): Promise<NextContractNumberDto> {
    const suffix = `/${year}/HĐLĐ`;
    const contracts = await this.prisma.contract.findMany({
      where: { number: { endsWith: suffix } },
      select: { number: true },
    });
    const taken = contracts
      .map(({ number }) => number.slice(0, -suffix.length))
      .filter((sequence) => /^\d{3,9}$/.test(sequence))
      .map(Number);
    const next = Math.max(0, ...taken) + 1;
    return { number: `${String(next).padStart(3, '0')}${suffix}` };
  }

  async createDownloadLink(paper: ContractPaper): Promise<SignedCopyDownloadLinkDto> {
    return this.createLink(paper, undefined);
  }

  async createOwnDownloadLink(
    paper: ContractPaper,
    user: CurrentUser,
  ): Promise<SignedCopyDownloadLinkDto> {
    return this.createLink(paper, await this.requireOwnEmployeeId(user));
  }

  async findEmployee(id: string): Promise<EmployeeWithContracts> {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      include: WITH_CONTRACTS,
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return employee;
  }

  async getEmployeeIdOf(contractId: string): Promise<string> {
    const contract = await this.prisma.contract.findUnique({
      where: { id: contractId },
      select: { employeeId: true },
    });
    if (contract === null) {
      throw new NotFoundException('No such contract');
    }
    return contract.employeeId;
  }

  async isNumberTaken(number: string, exceptId: string | null): Promise<boolean> {
    const holder = await this.prisma.contract.findUnique({
      where: { number },
      select: { id: true },
    });
    return holder !== null && holder.id !== exceptId;
  }

  async findAllowanceTypes(ids: readonly string[]): Promise<AllowanceType[]> {
    return ids.length === 0
      ? []
      : this.prisma.allowanceType.findMany({ where: { id: { in: [...ids] } } });
  }

  async countWorkingDays(from: string, to: string): Promise<number> {
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: buildOverlapFilter(from, to),
    });
    return toCalendarDays(entries, from, to).filter(
      ({ type }) => type === CalendarDayType.WORKING_DAY,
    ).length;
  }

  private async findDto(id: string, employeeId: string, user: CurrentUser): Promise<ContractDto> {
    const [employee, approver] = await Promise.all([
      this.findEmployee(employeeId),
      getApprover(this.prisma, user),
    ]);
    const contract = this.toContractDtos(employee, approver).find((dto) => dto.id === id);
    if (contract === undefined) {
      throw new NotFoundException('No such contract');
    }
    return contract;
  }

  /** Ids of employees and of contracts. */
  private async findIdsBySearch(text: string): Promise<Set<string>> {
    const [employeeIds, contractIds] = await Promise.all([
      findIdsByText(this.prisma, 'employees', ['full_name', 'code'], text),
      findIdsByText(this.prisma, 'contracts', ['number'], text),
    ]);
    return new Set([...employeeIds, ...contractIds]);
  }

  private async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await findOwnEmployeeId(this.prisma, user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  private async createLink(
    { contractId, appendixId }: ContractPaper,
    employeeId: string | undefined,
  ): Promise<SignedCopyDownloadLinkDto> {
    const version = await this.prisma.contractVersion.findFirst({
      where: {
        contract: { id: contractId, employeeId },
        ...(appendixId === null ? { sequence: 0 } : { id: appendixId, sequence: { gt: 0 } }),
      },
      select: {
        signedCopyFileId: true,
        signedCopyFileName: true,
        contract: { select: { employeeId: true } },
      },
    });
    if (
      version === null ||
      version.signedCopyFileId === null ||
      version.signedCopyFileName === null
    ) {
      throw new NotFoundException('No such signed copy');
    }
    const url = await this.files.createDownloadUrl(
      getSignedCopyKey(version.contract.employeeId, version.signedCopyFileId),
      version.signedCopyFileName,
    );
    return { url, expiresAt: getExpiry() };
  }

  private toPage(
    employee: EmployeeWithContracts,
    approver: Approver,
    query: ListOwnContractsQueryDto,
  ): Paged<ContractDto> {
    const { type } = query;
    const contracts = this.toContractDtos(employee, approver).filter(
      (contract) => type === undefined || type.includes(contract.type),
    );
    return Paged.slice(sortItems(contracts, query.sort, SORT_READERS), query);
  }

  /** From the newest. */
  private toContractDtos(employee: EmployeeWithContracts, approver: Approver): ContractDto[] {
    const today = getToday();
    const lastWorkingDay = formatOptionalDay(employee.lastWorkingDay);
    const isEditable = canEdit(approver, employee.id);
    const isOwn = isSelfApproval(approver, employee.id);
    return employee.contracts
      .map((contract, index): ContractDto => {
        const end = getEffectiveEnd(contract, employee.contracts[index + 1], lastWorkingDay);
        const day = end !== null && end < today ? end : today;
        const own = getContractVersion(contract);
        const current = contract.versions
          .filter(({ effectiveFrom }) => formatDay(effectiveFrom) <= day)
          .at(-1);
        const startDate = formatDay(contract.startDate);
        return {
          id: contract.id,
          employeeId: employee.id,
          employeeCode: employee.code,
          employeeName: employee.fullName,
          number: contract.number,
          type: contract.type,
          startDate,
          endDate: formatOptionalDay(contract.endDate),
          effectiveEndDate: end,
          probationJobGroup: contract.probationJobGroup,
          legalException: contract.legalException,
          status: getStatus(startDate, end, today),
          ...readContractTerms(own, this.cipher),
          currentTerms: readContractTerms(current ?? own, this.cipher),
          signedCopy: toSignedCopyDto(own),
          appendices: contract.versions
            .filter(({ sequence }) => sequence > 0)
            .map((version) => this.toAppendixDto(version))
            .reverse(),
          canEdit: isEditable,
          isOwn,
        };
      })
      .reverse();
  }

  private toAppendixDto(version: VersionWithAllowances): ContractAppendixDto {
    return {
      id: version.id,
      effectiveFrom: formatDay(version.effectiveFrom),
      ...readContractTerms(version, this.cipher),
      otherTerms: version.otherTerms,
      signedCopy: toSignedCopyDto(version),
    };
  }
}
