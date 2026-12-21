import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay, formatOptionalDay, toMomentFilter } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type { Employee } from '@api/generated/prisma/client';
import { ContractType, Gender, ProfileChangeRequestStatus } from '@api/generated/prisma/enums';
import { type Approver, canApprove } from '@api/modules/administration/administration.queries';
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
  listGivenFields,
  pickPersonalDetails,
  readPersonalDetails,
} from '@api/modules/employees/helpers/personal-details';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { EmployeesQueries } from './employees.queries';

export const WITH_EMPLOYEE = {
  employee: true,
} as const satisfies Prisma.ProfileChangeRequestInclude;

const SORT_COLUMNS: SortColumns<
  ProfileChangeSortField,
  Prisma.ProfileChangeRequestOrderByWithRelationInput
> = {
  employeeName: (direction) => ({ employee: { fullName: direction } }),
  createdAt: (direction) => ({ createdAt: direction }),
  status: (direction) => ({ status: direction }),
};

export type RequestWithEmployee = Prisma.ProfileChangeRequestGetPayload<{
  include: typeof WITH_EMPLOYEE;
}>;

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
    private readonly administrationQueries: AdministrationQueries,
    private readonly employeesQueries: EmployeesQueries,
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
          : { in: await this.employeesQueries.findIdsByPerson(query.q) },
    };
    return this.listRequests(where, query, await this.administrationQueries.getApprover(user));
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
        include: WITH_EMPLOYEE,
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
    const items = requests.map((request) =>
      this.toProfileChangeRequestDto(
        request,
        request.status === ProfileChangeRequestStatus.PENDING
          ? this.readCurrent(request.employee)
          : null,
        approver,
      ),
    );
    return Paged.of(items, total, query);
  }

  async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await this.administrationQueries.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  readCurrent(employee: Employee): ProfileChangeValues {
    return {
      ...readPersonalDetails(employee, this.cipher),
      startDate: formatDay(employee.startDate),
      contractType: employee.contractType,
      officialStartDate: formatOptionalDay(employee.officialStartDate),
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
    const startDate = read('startDate');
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
    return {
      ...personal,
      ...(startDate === undefined || startDate === null ? {} : { startDate }),
      ...(contractType === undefined || contractType === null || !isContractType(contractType)
        ? {}
        : { contractType }),
      ...(officialStartDate === undefined ? {} : { officialStartDate }),
    };
  }

  toProfileChangeRequestDto(
    request: RequestWithEmployee,
    current: ProfileChangeValues | null,
    approver: Approver | false,
  ): ProfileChangeRequestDto {
    const proposed = this.readStoredValues(request.proposedValues);
    const changes = listGivenFields(proposed).map((field): ProfileChangeDto => ({
      field,
      currentValue: current === null ? null : current[field],
      proposedValue: proposed[field] ?? null,
    }));
    const isPending = request.status === ProfileChangeRequestStatus.PENDING;
    return {
      id: request.id,
      employeeId: request.employeeId,
      employeeCode: request.employee.code,
      employeeName: request.employee.fullName,
      status: request.status,
      changes,
      rejectionReason: request.rejectionReason,
      createdAt: request.createdAt.toISOString(),
      decidedAt: request.decidedAt?.toISOString() ?? null,
      selfApproved: request.selfApproved,
      canDecide: approver !== false && isPending && canApprove(approver, request.employeeId),
    };
  }
}
