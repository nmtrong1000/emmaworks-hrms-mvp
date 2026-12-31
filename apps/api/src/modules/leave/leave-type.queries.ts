import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { ROLES } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatHalfDays } from '@api/common/datetime/date';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { type LeaveType, Prisma } from '@api/generated/prisma/client';
import { type Gender } from '@api/generated/prisma/enums';
import type {
  LeaveTypeDto,
  LeaveTypeSortField,
  ListLeaveTypesQueryDto,
} from './dto/leave-type.dto';
import { readBalanceRule } from './helpers/entitlement';
import { toHalfDays } from './helpers/leave-days';

const UNPAID_LEAVE_CODE = 'UNPAID';

const SORT_COLUMNS: SortColumns<LeaveTypeSortField, Prisma.LeaveTypeOrderByWithRelationInput> = {
  name: (direction) => ({ name: direction }),
  maxDaysPerRequest: (direction) => ({ maxDaysPerRequest: { sort: direction, nulls: 'last' } }),
  paid: (direction) => ({ paid: direction }),
  attachmentsAllowed: (direction) => ({ attachmentsAllowed: direction }),
  active: (direction) => ({ active: direction }),
};

export interface LeaveTypeInfo {
  readonly id: string;
  readonly name: string;
  readonly isAnnual: boolean;
  readonly reasonRequired: boolean;
  readonly maxHalfDaysPerRequest: number | null;
  readonly paid: boolean;
  readonly attachmentsAllowed: boolean;
  readonly active: boolean;
}

export interface LeavePolicyValues {
  readonly halfDaysPerMonth: number;
  readonly carryOverCapHalfDays: number;
  readonly yearlyRules: readonly {
    readonly gender: Gender | null;
    readonly minServiceYears: number;
    readonly yearlyHalfDays: number;
  }[];
}

/** The name of every other type, such as sick leave, is the reason. */
function isReasonRequired(type: LeaveType): boolean {
  return type.balanceRule !== null || type.code === UNPAID_LEAVE_CODE;
}

export function toLeaveTypeInfo(type: LeaveType): LeaveTypeInfo {
  return {
    id: type.id,
    name: type.name,
    isAnnual: type.balanceRule !== null,
    reasonRequired: isReasonRequired(type),
    maxHalfDaysPerRequest:
      type.maxDaysPerRequest === null ? null : toHalfDays(type.maxDaysPerRequest),
    paid: type.paid,
    attachmentsAllowed: type.attachmentsAllowed,
    active: type.active,
  };
}

export function toLeaveTypeDto(type: LeaveType): LeaveTypeDto {
  return {
    id: type.id,
    code: type.code,
    name: type.name,
    maxDaysPerRequest:
      type.maxDaysPerRequest === null ? null : formatHalfDays(toHalfDays(type.maxDaysPerRequest)),
    paid: type.paid,
    attachmentsAllowed: type.attachmentsAllowed,
    active: type.active,
    sortOrder: type.sortOrder,
    color: type.color,
    reasonRequired: isReasonRequired(type),
    balanceRule: readBalanceRule(type.balanceRule),
  };
}

@Injectable()
export class LeaveTypeQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListLeaveTypesQueryDto, user: CurrentUser): Promise<Paged<LeaveTypeDto>> {
    const where: Prisma.LeaveTypeWhereInput = {
      AND: [user.role === ROLES.ADMIN ? {} : { active: true }],
      paid: query.paid,
      attachmentsAllowed: query.attachmentsAllowed,
      active: query.active,
      id:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'leave_types', ['name'], query.q) },
    };
    const [types, total] = await Promise.all([
      this.prisma.leaveType.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [
          { sortOrder: 'asc' },
          { name: 'asc' },
          { id: 'asc' },
        ]),
        ...getPageWindow(query),
      }),
      this.prisma.leaveType.count({ where }),
    ]);
    return Paged.of(types.map(toLeaveTypeDto), total, query);
  }

  async findTypeInfo(id: string): Promise<LeaveTypeInfo | null> {
    const type = await this.prisma.leaveType.findUnique({ where: { id } });
    return type === null ? null : toLeaveTypeInfo(type);
  }

  async findAnnualType(): Promise<LeaveTypeInfo> {
    return toLeaveTypeInfo(await this.findAnnualRow());
  }

  async getPolicyValues(): Promise<LeavePolicyValues> {
    const rule = readBalanceRule((await this.findAnnualRow()).balanceRule);
    if (rule === null) {
      throw new Error('Annual leave has no balance rule');
    }
    return {
      halfDaysPerMonth: toHalfDays(rule.daysPerMonth),
      carryOverCapHalfDays: toHalfDays(rule.carryOverCap),
      yearlyRules: rule.yearlyRules.map((step) => ({
        gender: step.gender,
        minServiceYears: step.minServiceYears,
        yearlyHalfDays: toHalfDays(step.yearlyDays),
      })),
    };
  }

  private async findAnnualRow(): Promise<LeaveType> {
    return this.prisma.leaveType.findFirstOrThrow({
      where: { balanceRule: { not: Prisma.DbNull } },
    });
  }
}
