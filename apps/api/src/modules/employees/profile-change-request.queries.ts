import { Injectable, NotFoundException } from '@nestjs/common';
import { type Approver, canApprove } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay, formatOptionalDay, getToday, toMomentFilter } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { FileService } from '@api/common/files/file.service';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import { ContractType, Gender, ProfileChangeRequestStatus } from '@api/generated/prisma/enums';
import type { DownloadLinkDto } from './dto/employee-document.dto';
import type {
  ListProfileChangeRequestsQueryDto,
  ProfileChangeDto,
  ProfileChangeRequestDto,
  ProfileChangeSortField,
} from './dto/profile-change-request.dto';
import {
  ENCRYPTED_FIELDS,
  type ProfileChange,
  type ProfileChangeField,
  type ProfileChangeValues,
  SHIFT_FIELDS,
  WORK_FIELDS,
  listGivenFields,
  pickPersonalDetails,
  readPersonalDetails,
} from '@api/modules/employees/helpers/personal-details';
import { getDocumentKey, getExpiry } from './employee-document.queries';

export const WITH_DETAILS = {
  employee: {
    include: {
      department: { select: { name: true } },
      position: { select: { name: true } },
      shiftAssignments: {
        select: { shiftId: true, effectiveFrom: true, shift: { select: { name: true } } },
        orderBy: { effectiveFrom: 'desc' },
      },
    },
  },
  documents: { orderBy: [{ action: 'asc' }, { fileName: 'asc' }] },
} as const satisfies Prisma.ProfileChangeRequestInclude;

const SORT_COLUMNS: SortColumns<
  ProfileChangeSortField,
  Prisma.ProfileChangeRequestOrderByWithRelationInput
> = {
  employeeName: (direction) => ({ employee: { fullName: direction } }),
  createdAt: (direction) => ({ createdAt: direction }),
  status: (direction) => ({ status: direction }),
};

export type RequestWithDetails = Prisma.ProfileChangeRequestGetPayload<{
  include: typeof WITH_DETAILS;
}>;
type EmployeeWithShifts = RequestWithDetails['employee'];

/** The names of departments, positions and shifts by id. */
type NameById = ReadonlyMap<string, string>;

const NAMED_FIELDS: ReadonlySet<ProfileChangeField> = new Set([
  'departmentId',
  'positionId',
  'shiftId',
]);

/** The fields a request may not clear, so a stored null is left out. */
const REQUIRED_TEXT_FIELDS = [...WORK_FIELDS, ...SHIFT_FIELDS, 'startDate'] as const;

export function findShiftOn(employee: EmployeeWithShifts, day: string) {
  return employee.shiftAssignments.find(({ effectiveFrom }) => formatDay(effectiveFrom) <= day);
}

function isGender(value: string): value is Gender {
  return Object.values<string>(Gender).includes(value);
}

function isContractType(value: string): value is ContractType {
  return Object.values<string>(ContractType).includes(value);
}

@Injectable()
export class ProfileChangeRequestQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly files: FileService,
  ) {}

  async listOwnRequests(
    query: ListProfileChangeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const employeeId = await this.requireOwnEmployeeId(user);
    return this.listRequests({ employeeId }, query, false);
  }

  async listAllRequests(
    query: ListProfileChangeRequestsQueryDto,
    user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const where: Prisma.ProfileChangeRequestWhereInput = {
      employeeId:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'employees', ['full_name', 'code'], query.q) },
    };
    return this.listRequests(where, query, await getApprover(this.prisma, user));
  }

  private async listRequests(
    scope: Prisma.ProfileChangeRequestWhereInput,
    query: ListProfileChangeRequestsQueryDto,
    approver: Approver | false,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    const where: Prisma.ProfileChangeRequestWhereInput = {
      ...scope,
      status: { in: query.status },
      createdAt: toMomentFilter(query),
    };
    const [requests, total] = await Promise.all([
      this.prisma.profileChangeRequest.findMany({
        where,
        include: WITH_DETAILS,
        // PENDING sorts first in the enum.
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [
          { status: 'asc' },
          { createdAt: 'desc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.profileChangeRequest.count({ where }),
    ]);
    return Paged.of(await this.toProfileChangeRequestDtos(requests, approver), total, query);
  }

  async createOwnDownloadLink(
    id: string,
    documentId: string,
    user: CurrentUser,
  ): Promise<DownloadLinkDto> {
    return this.createDownloadLink(id, documentId, await this.requireOwnEmployeeId(user));
  }

  /** Only while the request is pending: a decision adds the file to the profile or deletes it. */
  async createDownloadLink(
    id: string,
    documentId: string,
    employeeId?: string,
  ): Promise<DownloadLinkDto> {
    const document = await this.prisma.profileChangeDocument.findFirst({
      where: {
        id: documentId,
        request: { id, employeeId, status: ProfileChangeRequestStatus.PENDING },
      },
      include: { request: { select: { employeeId: true } } },
    });
    if (document === null) {
      throw new NotFoundException('No such document');
    }
    const url = await this.files.createDownloadUrl(
      getDocumentKey(document.request.employeeId, document.documentId ?? document.id),
      document.fileName,
    );
    return { url, expiresAt: getExpiry() };
  }

  async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await findOwnEmployeeId(this.prisma, user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  readCurrent(employee: EmployeeWithShifts): ProfileChangeValues {
    return {
      code: employee.code,
      fullName: employee.fullName,
      workEmail: employee.workEmail,
      departmentId: employee.departmentId,
      positionId: employee.positionId,
      ...readPersonalDetails(employee, this.cipher),
      startDate: formatDay(employee.startDate),
      contractType: employee.contractType,
      officialStartDate: formatOptionalDay(employee.officialStartDate),
      shiftId: findShiftOn(employee, getToday())?.shiftId ?? null,
      shiftEffectiveFrom: null,
    };
  }

  readStoredValues(stored: Prisma.JsonValue): ProfileChange {
    if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
      return {};
    }
    // undefined: not in the request; null: cleared.
    const read = (field: ProfileChangeField): string | null | undefined => {
      const value = stored[field];
      if (value === undefined) {
        return undefined;
      }
      if (typeof value !== 'string') {
        return null;
      }
      return ENCRYPTED_FIELDS.has(field) ? this.cipher.decrypt(value) : value;
    };
    const gender = read('gender');
    const contractType = read('contractType');
    const officialStartDate = read('officialStartDate');
    const personal = pickPersonalDetails({
      dateOfBirth: read('dateOfBirth'),
      gender: gender !== undefined && gender !== null && isGender(gender) ? gender : undefined,
      phone: read('phone'),
      address: read('address'),
      nationalIdNumber: read('nationalIdNumber'),
      nationalIdIssueDate: read('nationalIdIssueDate'),
      nationalIdIssuePlace: read('nationalIdIssuePlace'),
      bankName: read('bankName'),
      bankAccountNumber: read('bankAccountNumber'),
      bankAccountHolder: read('bankAccountHolder'),
    });
    const required: ProfileChange = {};
    for (const field of REQUIRED_TEXT_FIELDS) {
      const value = read(field);
      if (value !== undefined && value !== null) {
        Object.assign(required, { [field]: value });
      }
    }
    return {
      ...personal,
      ...required,
      ...(contractType === undefined || contractType === null || !isContractType(contractType)
        ? {}
        : { contractType }),
      ...(officialStartDate === undefined ? {} : { officialStartDate }),
    };
  }

  async toProfileChangeRequestDto(
    request: RequestWithDetails,
    approver: Approver | false,
  ): Promise<ProfileChangeRequestDto> {
    const [dto] = await this.toProfileChangeRequestDtos([request], approver);
    return dto;
  }

  private async toProfileChangeRequestDtos(
    requests: readonly RequestWithDetails[],
    approver: Approver | false,
  ): Promise<ProfileChangeRequestDto[]> {
    const proposals = requests.map((request) => this.readStoredValues(request.proposedValues));
    const names = await this.findNames(proposals);
    return requests.map((request, index) => this.toDto(request, proposals[index], names, approver));
  }

  private async findNames(proposals: readonly ProfileChange[]): Promise<NameById> {
    const find = async (
      field: 'departmentId' | 'positionId' | 'shiftId',
      read: (ids: string[]) => Promise<{ id: string; name: string }[]>,
    ) => {
      const ids = proposals.flatMap((proposed) => proposed[field] ?? []);
      return ids.length === 0 ? [] : read(ids);
    };
    const select = { id: true, name: true } as const;
    const rows = await Promise.all([
      find('departmentId', (ids) =>
        this.prisma.department.findMany({ where: { id: { in: ids } }, select }),
      ),
      find('positionId', (ids) =>
        this.prisma.position.findMany({ where: { id: { in: ids } }, select }),
      ),
      find('shiftId', (ids) => this.prisma.shift.findMany({ where: { id: { in: ids } }, select })),
    ]);
    return new Map(rows.flat().map(({ id, name }) => [id, name]));
  }

  private toDto(
    request: RequestWithDetails,
    proposed: ProfileChange,
    names: NameById,
    approver: Approver | false,
  ): ProfileChangeRequestDto {
    const { employee } = request;
    const current: ProfileChangeValues = {
      ...this.readCurrent(employee),
      departmentId: employee.department.name,
      positionId: employee.position.name,
      shiftId: findShiftOn(employee, getToday())?.shift.name ?? null,
    };
    const isPending = request.status === ProfileChangeRequestStatus.PENDING;
    const changes = listGivenFields(proposed).map((field): ProfileChangeDto => {
      const value = proposed[field] ?? null;
      return {
        field,
        currentValue: isPending ? current[field] : null,
        proposedValue:
          value !== null && NAMED_FIELDS.has(field) ? (names.get(value) ?? null) : value,
      };
    });
    return {
      id: request.id,
      employeeId: request.employeeId,
      employeeCode: request.employee.code,
      employeeName: request.employee.fullName,
      status: request.status,
      changes,
      documents: request.documents.map(({ id, action, type, fileName, sizeBytes }) => ({
        id,
        action,
        type,
        fileName,
        sizeBytes,
      })),
      rejectionReason: request.rejectionReason,
      createdAt: request.createdAt.toISOString(),
      decidedAt: request.decidedAt?.toISOString() ?? null,
      selfApproved: request.selfApproved,
      canDecide: approver !== false && isPending && canApprove(approver, request.employeeId),
    };
  }
}
