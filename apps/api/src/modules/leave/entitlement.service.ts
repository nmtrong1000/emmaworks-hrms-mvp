import { Injectable } from '@nestjs/common';
import { getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatHalfDays, formatOptionalDay, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { LeaveEntitlement } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ContractType,
  EmployeeStatus,
  LeaveEntitlementSource,
} from '@api/generated/prisma/enums';
import { refuseUndecidable } from '@api/modules/leave/helpers/leader-rules';
import { toHalfDays } from './helpers/leave-days';
import { type LeavePolicyValues, LeaveTypeQueries } from './leave-type.queries';
import { type LeaveProfile, LeaveProfileQueries } from './leave-profile.queries';
import { type LeaveBalanceDto, type UpdateLeaveBalanceDto } from './dto/leave.dto';
import { LeaveErrorCode } from './leave.errors';
import { EntitlementQueries, keepsRow, calculateRow } from './entitlement.queries';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';

function toSnapshot(row: LeaveEntitlement) {
  return {
    year: row.year,
    entitledDays: formatHalfDays(toHalfDays(row.entitledDays)),
    source: row.source,
    carryOverCap: formatHalfDays(toHalfDays(row.carryOverCap)),
    gender: row.gender,
    officialStartDate: formatOptionalDay(row.officialStartDate),
  };
}

@Injectable()
export class EntitlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly leaveProfileQueries: LeaveProfileQueries,
    private readonly entitlementQueries: EntitlementQueries,
    private readonly leaveTypeQueries: LeaveTypeQueries,
  ) {}

  async updateOpeningBalance(
    employeeId: string,
    year: number,
    input: UpdateLeaveBalanceDto,
    user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    const profile = await this.entitlementQueries.requireProfile(employeeId);
    const approver = await getApprover(this.prisma, user);
    refuseUndecidable(approver, employeeId);
    await this.setOpeningBalance(profile, year, input.openingDays, approver.accountId);
    return this.entitlementQueries.getBalanceDto(profile, year, true);
  }

  /**
   * Saves each active employee's row of the year that is missing or no longer fits, with the
   * policy of now. It runs before Admin changes the policy, so the rows already granted keep the
   * old one, and on 1 January for the year that ends.
   */
  async freezeYear(year: number, actorAccountId: string | null): Promise<void> {
    const policy = await this.leaveTypeQueries.getPolicyValues();
    const profiles = await this.leaveProfileQueries.list(EmployeeStatus.ACTIVE);
    // An opening balance saved meanwhile is not overwritten. Ids in order, so two freezes cannot
    // deadlock.
    for (const id of profiles.map((profile) => profile.id).sort()) {
      await takeLock(this.prisma, LockArea.LEAVE, id);
    }
    const rows = new Map(
      (
        await this.prisma.leaveEntitlement.findMany({
          where: { year, employeeId: { in: profiles.map(({ id }) => id) } },
        })
      ).map((row) => [row.employeeId, row]),
    );
    for (const profile of profiles) {
      const row = rows.get(profile.id) ?? null;
      if (!keepsRow(profile, year, row)) {
        await this.save(profile, year, policy, row, actorAccountId);
      }
    }
  }

  async grantYear(year: number): Promise<{ granted: number; notCalculated: number }> {
    await this.prisma.transaction(() => this.freezeYear(year - 1, null));
    const policy = await this.leaveTypeQueries.getPolicyValues();
    const profiles = await this.leaveProfileQueries.list(EmployeeStatus.ACTIVE);
    let granted = 0;
    let notCalculated = 0;
    for (const profile of profiles) {
      const saved = await this.prisma.transaction(async () => {
        // An opening balance HR saves meanwhile is kept, not overwritten.
        await takeLock(this.prisma, LockArea.LEAVE, profile.id);
        const row = await this.prisma.leaveEntitlement.findUnique({
          where: { employeeId_year: { employeeId: profile.id, year } },
        });
        if (row?.source === LeaveEntitlementSource.OPENING_BALANCE) return row;
        return this.save(profile, year, policy, row, null);
      });
      if (saved === null) {
        notCalculated += 1;
      } else {
        granted += 1;
      }
    }
    return { granted, notCalculated };
  }

  async setOpeningBalance(
    profile: LeaveProfile,
    year: number,
    openingDays: string,
    actorAccountId: string | null,
  ): Promise<void> {
    if (profile.contractType === null || profile.contractType === ContractType.PROBATION) {
      throw new BusinessException(
        LeaveErrorCode.OPENING_BALANCE_ON_PROBATION,
        'An employee on probation or without a contract has no annual leave to enter',
      );
    }
    const policy = await this.leaveTypeQueries.getPolicyValues();
    await this.prisma.transaction(async () => {
      // The employee's leave requests wait, so none is sent between the check and the save.
      await takeLock(this.prisma, LockArea.LEAVE, profile.id);
      if (!(await this.entitlementQueries.isOpeningBalanceEditable(profile, year))) {
        throw new BusinessException(
          LeaveErrorCode.OPENING_BALANCE_LOCKED,
          'The employee has sent a leave request; the opening balance cannot change',
        );
      }
      const before = await this.prisma.leaveEntitlement.findUnique({
        where: { employeeId_year: { employeeId: profile.id, year } },
      });
      const data = {
        entitledDays: openingDays,
        source: LeaveEntitlementSource.OPENING_BALANCE,
        carryOverCap: formatHalfDays(policy.carryOverCapHalfDays),
        gender: profile.gender,
        officialStartDate:
          profile.officialStartDate === null ? null : parseDay(profile.officialStartDate),
      };
      const after = await this.prisma.leaveEntitlement.upsert({
        where: { employeeId_year: { employeeId: profile.id, year } },
        create: { employeeId: profile.id, year, ...data },
        update: data,
      });
      await this.recordChange(before, after, actorAccountId);
    });
  }

  private async save(
    profile: LeaveProfile,
    year: number,
    policy: LeavePolicyValues,
    before: LeaveEntitlement | null,
    actorAccountId: string | null,
  ): Promise<LeaveEntitlement | null> {
    const data = calculateRow(profile, year, policy);
    if (data === null) {
      if (before !== null) {
        await this.prisma.leaveEntitlement.delete({ where: { id: before.id } });
        await this.recordChange(before, null, actorAccountId);
      }
      return null;
    }
    const after = await this.prisma.leaveEntitlement.upsert({
      where: { employeeId_year: { employeeId: profile.id, year } },
      create: { employeeId: profile.id, year, ...data },
      update: data,
    });
    await this.recordChange(before, after, actorAccountId);
    return after;
  }

  private async recordChange(
    before: LeaveEntitlement | null,
    after: LeaveEntitlement | null,
    actorAccountId: string | null,
  ): Promise<void> {
    const changes = listChanges(
      before === null ? null : toSnapshot(before),
      after === null ? null : toSnapshot(after),
    );
    if (changes.length === 0) {
      return;
    }
    const row = after ?? before;
    if (row === null) {
      return;
    }
    await this.auditLog.record({
      actorAccountId,
      action:
        before === null
          ? AuditAction.CREATE
          : after === null
            ? AuditAction.DELETE
            : AuditAction.UPDATE,
      entityType: AuditEntityType.LEAVE_ENTITLEMENT,
      entityId: row.id,
      employeeId: row.employeeId,
      changes,
    });
  }
}
