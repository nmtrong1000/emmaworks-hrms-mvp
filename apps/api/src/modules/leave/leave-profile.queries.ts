import { Injectable } from '@nestjs/common';
import { CONTRACT_SUMMARY_FIELDS, summarizeContracts } from '@api/common/contracts/contract-terms';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, formatOptionalDay } from '@api/common/datetime/date';
import type { Prisma } from '@api/generated/prisma/client';
import type { ContractType, EmployeeStatus, Gender } from '@api/generated/prisma/enums';

export interface LeaveProfile {
  readonly id: string;
  readonly code: string;
  readonly fullName: string;
  readonly status: EmployeeStatus;
  readonly contractType: ContractType | null;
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
  contracts: { select: CONTRACT_SUMMARY_FIELDS },
} as const satisfies Prisma.EmployeeSelect;

function toLeaveProfile({
  contracts,
  ...employee
}: Prisma.EmployeeGetPayload<{ select: typeof LEAVE_PROFILE_FIELDS }>): LeaveProfile {
  const { contractType, officialStartDate } = summarizeContracts(employee, contracts);
  return {
    ...employee,
    contractType,
    startDate: formatDay(employee.startDate),
    officialStartDate,
    lastWorkingDay: formatOptionalDay(employee.lastWorkingDay),
  };
}

@Injectable()
export class LeaveProfileQueries {
  constructor(private readonly prisma: PrismaService) {}

  async find(employeeId: string): Promise<LeaveProfile | null> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: LEAVE_PROFILE_FIELDS,
    });
    return employee === null ? null : toLeaveProfile(employee);
  }

  async list(status: EmployeeStatus): Promise<LeaveProfile[]> {
    const employees = await this.prisma.employee.findMany({
      where: { status },
      select: LEAVE_PROFILE_FIELDS,
      orderBy: { code: 'asc' },
    });
    return employees.map(toLeaveProfile);
  }
}
