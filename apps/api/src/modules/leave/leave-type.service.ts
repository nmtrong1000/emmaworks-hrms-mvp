import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatHalfDays } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type LeaveType, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import type { CreateLeaveTypeDto, LeaveTypeDto, UpdateLeaveTypeDto } from './dto/leave-type.dto';
import { LeaveErrorCode } from './leave.errors';
import { type BalanceRule, findBalanceRuleProblem } from './helpers/entitlement';
import { toHalfDays } from './helpers/leave-days';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import { toLeaveTypeDto } from './leave-type.queries';
import type { DatabaseClient } from '@api/common/audit-log/audit-log.service';
import { getToday } from '@api/common/datetime/date';
import { EntitlementService } from './entitlement.service';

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
    private readonly administrationQueries: AdministrationQueries,
    private readonly entitlements: EntitlementService,
  ) {}

  async create(input: CreateLeaveTypeDto, actor: CurrentUser): Promise<LeaveTypeDto> {
    checkMaxDays(input.maxDaysPerRequest, false);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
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
      // The rows granted so far keep the rule they were granted with.
      input.balanceRule === undefined
        ? undefined
        : (client, actorAccountId) =>
            this.entitlements.freezeYear(client, Number(getToday().slice(0, 4)), actorAccountId),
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

  private async save(
    id: string,
    before: LeaveTypeDto,
    data: Prisma.LeaveTypeUpdateInput,
    actor: CurrentUser,
    beforeSave?: (client: DatabaseClient, actorAccountId: string | null) => Promise<void>,
  ): Promise<LeaveTypeDto> {
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    return this.prisma.$transaction(async (client) => {
      await beforeSave?.(client, actorAccountId);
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
}
