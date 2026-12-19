import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatHalfDays } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { type LeaveType, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType, type Gender } from '@api/generated/prisma/enums';
import { AdministrationService } from '@api/modules/administration/administration.service';
import type {
  CreateLeaveTypeDto,
  LeaveTypeDto,
  LeaveTypeSortField,
  ListLeaveTypesQueryDto,
  UpdateLeaveTypeDto,
} from './dto/leave-type.dto';
import { LeaveErrorCode } from './leave.errors';
import { type BalanceRule, findBalanceRuleProblem, readBalanceRule } from './helpers/entitlement';
import { toHalfDays } from './helpers/leave-days';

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

export function toLeaveTypeInfo(type: LeaveType): LeaveTypeInfo {
  return {
    id: type.id,
    name: type.name,
    isAnnual: type.balanceRule !== null,
    maxHalfDaysPerRequest:
      type.maxDaysPerRequest === null ? null : toHalfDays(type.maxDaysPerRequest),
    paid: type.paid,
    attachmentsAllowed: type.attachmentsAllowed,
    active: type.active,
  };
}

function toLeaveTypeDto(type: LeaveType): LeaveTypeDto {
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
    balanceRule: readBalanceRule(type.balanceRule),
  };
}

function toTypeSnapshot(type: LeaveTypeDto) {
  return {
    name: type.name,
    maxDaysPerRequest: type.maxDaysPerRequest,
    paid: type.paid,
    attachmentsAllowed: type.attachmentsAllowed,
    active: type.active,
    sortOrder: type.sortOrder,
    color: type.color,
    balanceRule: type.balanceRule === null ? null : JSON.stringify(type.balanceRule),
  };
}

/** The rule as saved: days written as the API writes them, so "14.0" and "14" are the same. */
function normalizeBalanceRule(rule: BalanceRule): BalanceRule {
  const formatDays = (value: string) => formatHalfDays(toHalfDays(value));
  return {
    daysPerMonth: formatDays(rule.daysPerMonth),
    carryOverCap: formatDays(rule.carryOverCap),
    yearlyRules: rule.yearlyRules.map((step) => ({
      gender: step.gender,
      minServiceYears: step.minServiceYears,
      yearlyDays: formatDays(step.yearlyDays),
    })),
  };
}

function checkBalanceRule(rule: BalanceRule | undefined, hasBalance: boolean): void {
  if (rule === undefined) {
    return;
  }
  if (!hasBalance) {
    throw new BusinessException(
      LeaveErrorCode.TYPE_BALANCE_RULE_NOT_ALLOWED,
      'Only annual leave has a balance rule',
    );
  }
  const problem = findBalanceRuleProblem(rule);
  if (problem !== null) {
    throw new BusinessException(LeaveErrorCode.TYPE_BALANCE_RULE_INVALID, problem);
  }
}

/** A maximum per request is more than 0 days, and annual leave has none: its limit is the balance. */
function checkMaxDays(maxDaysPerRequest: string | null | undefined, isAnnual: boolean): void {
  if (maxDaysPerRequest === undefined || maxDaysPerRequest === null) {
    return;
  }
  if (isAnnual || toHalfDays(maxDaysPerRequest) === 0) {
    throw new BusinessException(
      LeaveErrorCode.TYPE_INVALID_MAX_DAYS,
      'Annual leave has no maximum per request, and a maximum is more than 0 days',
    );
  }
}

@Injectable()
export class LeaveTypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  async list(query: ListLeaveTypesQueryDto, user: CurrentUser): Promise<Paged<LeaveTypeDto>> {
    const where: Prisma.LeaveTypeWhereInput = {
      AND: [user.role === Role.ADMIN ? {} : { active: true }],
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

  async create(input: CreateLeaveTypeDto, actor: CurrentUser): Promise<LeaveTypeDto> {
    checkMaxDays(input.maxDaysPerRequest, false);
    const actorAccountId = await this.administration.getActorAccountId(actor);
    return this.prisma.$transaction(async (client) => {
      const created = toLeaveTypeDto(
        await client.leaveType.create({
          data: {
            name: input.name,
            maxDaysPerRequest: input.maxDaysPerRequest,
            paid: input.paid,
            attachmentsAllowed: input.attachmentsAllowed,
            sortOrder: input.sortOrder ?? 0,
            color: input.color,
          },
        }),
      );
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.CREATE,
        entityType: AuditEntityType.LEAVE_TYPE,
        entityId: created.id,
        changes: listChanges(null, toTypeSnapshot(created)),
      });
      return created;
    });
  }

  async update(id: string, input: UpdateLeaveTypeDto, actor: CurrentUser): Promise<LeaveTypeDto> {
    const before = toLeaveTypeDto(await this.findType(id));
    const hasBalance = before.balanceRule !== null;
    checkMaxDays(input.maxDaysPerRequest, hasBalance);
    checkBalanceRule(input.balanceRule, hasBalance);
    return this.save(
      id,
      before,
      {
        name: input.name,
        maxDaysPerRequest: input.maxDaysPerRequest,
        paid: input.paid,
        attachmentsAllowed: input.attachmentsAllowed,
        sortOrder: input.sortOrder,
        color: input.color,
        ...(input.balanceRule === undefined
          ? {}
          : { balanceRule: normalizeBalanceRule(input.balanceRule) }),
      },
      actor,
    );
  }

  async setActive(id: string, active: boolean, actor: CurrentUser): Promise<LeaveTypeDto> {
    const before = toLeaveTypeDto(await this.findType(id));
    if (!active && before.balanceRule !== null) {
      throw new BusinessException(
        LeaveErrorCode.TYPE_ANNUAL_ALWAYS_ACTIVE,
        'Annual leave cannot be deactivated',
      );
    }
    return this.save(id, before, { active }, actor);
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

  private async save(
    id: string,
    before: LeaveTypeDto,
    data: Prisma.LeaveTypeUpdateInput,
    actor: CurrentUser,
  ): Promise<LeaveTypeDto> {
    const actorAccountId = await this.administration.getActorAccountId(actor);
    return this.prisma.$transaction(async (client) => {
      const after = toLeaveTypeDto(await client.leaveType.update({ where: { id }, data }));
      const changes = listChanges(toTypeSnapshot(before), toTypeSnapshot(after));
      if (changes.length > 0) {
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.LEAVE_TYPE,
          entityId: id,
          changes,
        });
      }
      return after;
    });
  }

  private async findType(id: string): Promise<LeaveType> {
    const type = await this.prisma.leaveType.findUnique({ where: { id } });
    if (type === null) {
      throw new NotFoundException('No such leave type');
    }
    return type;
  }

  private async findAnnualRow(): Promise<LeaveType> {
    return this.prisma.leaveType.findFirstOrThrow({
      where: { balanceRule: { not: Prisma.DbNull } },
    });
  }
}
