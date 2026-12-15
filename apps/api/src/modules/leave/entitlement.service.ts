import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import type { DatabaseClient } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, formatOptionalDay, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { LeaveEntitlement } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  ContractType,
  EmployeeStatus,
  LeaveEntitlementSource,
  LeaveRequestStatus,
} from '@api/generated/prisma/enums';
import {
  AdministrationService,
  canApprove,
} from '@api/modules/administration/administration.service';
import { formatHalfDays, toHalfDays, countHalfDays } from './helpers/leave-days';
import { LeaveTypeService, type LeavePolicyValues } from './leave-type.service';
import {
  CalendarDayType,
  WorkingCalendarService,
} from '@api/modules/administration/working-calendar.service';
import { EmployeesService, type LeaveProfile } from '@api/modules/employees/employees.service';
import {
  EntitlementStatus,
  type LeaveBalanceDto,
  type UpdateLeaveBalanceDto,
} from './dto/leave.dto';
import {
  calculateCarryOver,
  calculateEntitlement,
  calculateEntitlementUntil,
} from './helpers/entitlement';
import { LeaveErrorCode } from './leave.errors';

/** The annual leave of one year, in half days. */
export interface Balance {
  readonly year: number;
  readonly status: EntitlementStatus;
  readonly openingBalance: boolean;
  readonly entitled: number;
  readonly carriedOver: number;
  readonly used: number;
  readonly pending: number;
  readonly available: number;
  /** The last working day of a resigned employee in that year. */
  readonly asOf: string | null;
}

const NOT_CALCULATED = (year: number): Balance => ({
  year,
  status: EntitlementStatus.NOT_CALCULATED,
  openingBalance: false,
  entitled: 0,
  carriedOver: 0,
  used: 0,
  pending: 0,
  available: 0,
  asOf: null,
});

function getYear(day: string): number {
  return Number(day.slice(0, 4));
}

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

/**
 * Annual leave entitlements: stored per employee and year, so a later policy change does not
 * move them; carry-over, used and available days are worked out when read. A stored row that
 * no longer fits the profile, after HR changed the gender or official start, is recalculated
 * when read.
 */
@Injectable()
export class EntitlementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly leaveTypes: LeaveTypeService,
    private readonly calendar: WorkingCalendarService,
    private readonly employees: EmployeesService,
    private readonly administration: AdministrationService,
  ) {}

  /** The logged-in user's annual leave of a year; this year by default. */
  async getOwnBalance(
    user: CurrentUser,
    year: number = getYear(getToday()),
  ): Promise<LeaveBalanceDto> {
    const employeeId = await this.administration.getEmployeeIdOf(user);
    const profile = employeeId === null ? null : await this.employees.findLeaveProfile(employeeId);
    if (profile === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return this.getBalanceDto(profile, year, false);
  }

  async getEmployeeBalance(employeeId: string, year: number): Promise<LeaveBalanceDto> {
    return this.getBalanceDto(await this.requireProfile(employeeId), year, true);
  }

  async updateOpeningBalance(
    employeeId: string,
    year: number,
    input: UpdateLeaveBalanceDto,
    user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    const profile = await this.requireProfile(employeeId);
    const approver = await this.administration.getApprover(user);
    if (!canApprove(approver, employeeId)) {
      throw new BusinessException(
        LeaveErrorCode.OWN_REQUEST,
        'Another active HR user enters your opening balance',
      );
    }
    await this.setOpeningBalance(profile, year, input.openingDays, approver.accountId);
    return this.getBalanceDto(profile, year, true);
  }

  private async requireProfile(employeeId: string): Promise<LeaveProfile> {
    const profile = await this.employees.findLeaveProfile(employeeId);
    if (profile === null) {
      throw new NotFoundException('No such employee');
    }
    return profile;
  }

  async getBalanceDto(
    profile: LeaveProfile,
    year: number,
    isHr: boolean,
  ): Promise<LeaveBalanceDto> {
    const balance = await this.getBalance(this.prisma, profile, year, null);
    const editable = isHr && (await this.isOpeningBalanceEditable(profile, year));
    return {
      year,
      status: balance.status,
      openingBalance: balance.openingBalance,
      openingBalanceEditable: editable,
      entitledDays: formatHalfDays(balance.entitled),
      carriedOverDays: formatHalfDays(balance.carriedOver),
      usedDays: formatHalfDays(balance.used),
      pendingDays: formatHalfDays(balance.pending),
      availableDays: formatHalfDays(balance.available),
      asOf: balance.asOf,
    };
  }

  /**
   * The annual leave of a year. The year's row is made if missing, and every row up to it is
   * recalculated if it no longer fits the profile.
   */
  async getBalance(
    client: DatabaseClient,
    profile: LeaveProfile,
    year: number,
    actorAccountId: string | null,
  ): Promise<Balance> {
    const policy = await this.leaveTypes.getPolicyValues();
    const current = await this.ensure(client, profile, year, policy, actorAccountId);
    if (current === null) {
      return NOT_CALCULATED(year);
    }
    const rows = await client.leaveEntitlement.findMany({
      where: { employeeId: profile.id, year: { lte: year } },
      orderBy: { year: 'asc' },
    });
    const firstYear = rows[0]?.year ?? year;
    const usage = await this.countAnnualUsage(client, profile.id, firstYear, year);
    let previous: { year: number; left: number } | null = null;
    let balance: Balance = NOT_CALCULATED(year);
    for (const row of rows) {
      const opening = row.source === LeaveEntitlementSource.OPENING_BALANCE;
      const carried: number =
        opening || previous === null || previous.year !== row.year - 1
          ? 0
          : calculateCarryOver(previous.left, toHalfDays(row.carryOverCap));
      let entitled = toHalfDays(row.entitledDays);
      let asOf: string | null = null;
      if (
        !opening &&
        profile.lastWorkingDay !== null &&
        getYear(profile.lastWorkingDay) === row.year
      ) {
        asOf = profile.lastWorkingDay;
        entitled = calculateEntitlementUntil(profile, profile.lastWorkingDay, policy) ?? entitled;
      }
      const used = usage.get(row.year)?.used ?? 0;
      const pending = usage.get(row.year)?.pending ?? 0;
      const available: number = entitled + carried - used - pending;
      balance = {
        year: row.year,
        status: EntitlementStatus.CALCULATED,
        openingBalance: opening,
        entitled,
        carriedOver: carried,
        used,
        pending,
        available,
        asOf,
      };
      previous = { year: row.year, left: available };
    }
    return balance;
  }

  /**
   * The stored row of a year, made or recalculated to fit the profile; null when the profile
   * cannot be calculated. A past year is only read, and an opening balance is never changed.
   */
  async ensure(
    client: DatabaseClient,
    profile: LeaveProfile,
    year: number,
    policy: LeavePolicyValues,
    actorAccountId: string | null,
  ): Promise<LeaveEntitlement | null> {
    const row = await client.leaveEntitlement.findUnique({
      where: { employeeId_year: { employeeId: profile.id, year } },
    });
    if (row?.source === LeaveEntitlementSource.OPENING_BALANCE) {
      return row;
    }
    const fitsProfile =
      row !== null &&
      row.gender === profile.gender &&
      formatOptionalDay(row.officialStartDate) === profile.officialStartDate;
    if (year < getYear(getToday())) {
      // A past year is never made or recalculated: a new row would change later carry-overs.
      return row;
    }
    if (row !== null && fitsProfile) {
      return row;
    }
    return this.save(client, profile, year, policy, row, actorAccountId);
  }

  /**
   * The 1 January job: every active employee's row of the year, with the policy of the day; a
   * row made ahead is recalculated, an opening balance is kept. Running it twice gives the same
   * result.
   */
  async grantYear(year: number): Promise<{ granted: number; notCalculated: number }> {
    const policy = await this.leaveTypes.getPolicyValues();
    const profiles = await this.employees.listLeaveProfiles(EmployeeStatus.ACTIVE);
    const rows = new Map(
      (
        await this.prisma.leaveEntitlement.findMany({
          where: { year, employeeId: { in: profiles.map(({ id }) => id) } },
        })
      ).map((row) => [row.employeeId, row]),
    );
    let granted = 0;
    let notCalculated = 0;
    for (const profile of profiles) {
      const row = rows.get(profile.id) ?? null;
      if (row?.source === LeaveEntitlementSource.OPENING_BALANCE) {
        granted += 1;
        continue;
      }
      const saved = await this.prisma.$transaction((client) =>
        this.save(client, profile, year, policy, row, null),
      );
      if (saved === null) {
        notCalculated += 1;
      } else {
        granted += 1;
      }
    }
    return { granted, notCalculated };
  }

  /** HR enters the remaining annual leave at go-live, until the employee's first request. */
  async setOpeningBalance(
    profile: LeaveProfile,
    year: number,
    openingDays: string,
    actorAccountId: string | null,
  ): Promise<void> {
    if (profile.contractType === ContractType.PROBATION) {
      throw new BusinessException(
        LeaveErrorCode.OPENING_BALANCE_ON_PROBATION,
        'An employee on probation has no annual leave to enter',
      );
    }
    if (!(await this.isOpeningBalanceEditable(profile, year))) {
      throw new BusinessException(
        LeaveErrorCode.OPENING_BALANCE_LOCKED,
        'The employee has sent a leave request; the opening balance cannot change',
      );
    }
    const policy = await this.leaveTypes.getPolicyValues();
    await this.prisma.$transaction(async (client) => {
      const before = await client.leaveEntitlement.findUnique({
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
      const after = await client.leaveEntitlement.upsert({
        where: { employeeId_year: { employeeId: profile.id, year } },
        create: { employeeId: profile.id, year, ...data },
        update: data,
      });
      await this.recordChange(client, before, after, actorAccountId);
    });
  }

  /**
   * An opening balance can be set for this year, for an employee past probation, until they send
   * a leave request.
   */
  async isOpeningBalanceEditable(profile: LeaveProfile, year: number): Promise<boolean> {
    if (year !== getYear(getToday()) || profile.contractType === ContractType.PROBATION) {
      return false;
    }
    const requests = await this.prisma.leaveRequest.count({ where: { employeeId: profile.id } });
    return requests === 0;
  }

  private async save(
    client: DatabaseClient,
    profile: LeaveProfile,
    year: number,
    policy: LeavePolicyValues,
    before: LeaveEntitlement | null,
    actorAccountId: string | null,
  ): Promise<LeaveEntitlement | null> {
    const halfDays = calculateEntitlement(profile, year, policy);
    if (halfDays === null) {
      if (before !== null) {
        await client.leaveEntitlement.delete({ where: { id: before.id } });
        await this.recordChange(client, before, null, actorAccountId);
      }
      return null;
    }
    const data = {
      entitledDays: formatHalfDays(halfDays),
      source: LeaveEntitlementSource.CALCULATED,
      carryOverCap: formatHalfDays(policy.carryOverCapHalfDays),
      gender: profile.gender,
      officialStartDate:
        profile.officialStartDate === null ? null : parseDay(profile.officialStartDate),
    };
    const after = await client.leaveEntitlement.upsert({
      where: { employeeId_year: { employeeId: profile.id, year } },
      create: { employeeId: profile.id, year, ...data },
      update: data,
    });
    await this.recordChange(client, before, after, actorAccountId);
    return after;
  }

  private async recordChange(
    client: DatabaseClient,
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
    await this.auditLog.record(client, {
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

  /** Approved and pending annual leave per year, in half days of working days. */
  private async countAnnualUsage(
    client: DatabaseClient,
    employeeId: string,
    firstYear: number,
    lastYear: number,
  ): Promise<Map<number, { used: number; pending: number }>> {
    const annual = await this.leaveTypes.findAnnualType();
    const from = `${firstYear}-01-01`;
    const to = `${lastYear}-12-31`;
    const requests = await client.leaveRequest.findMany({
      select: { startDate: true, startHalf: true, endDate: true, endHalf: true, status: true },
      where: {
        employeeId,
        leaveTypeId: annual.id,
        status: { in: [LeaveRequestStatus.PENDING, LeaveRequestStatus.APPROVED] },
        startDate: { gte: parseDay(from), lte: parseDay(to) },
      },
    });
    const usage = new Map<number, { used: number; pending: number }>();
    if (requests.length === 0) {
      return usage;
    }
    const workingDates = await this.getWorkingDates(from, to);
    for (const request of requests) {
      const startDate = formatDay(request.startDate);
      const halfDays = countHalfDays(
        {
          startDate,
          startHalf: request.startHalf,
          endDate: formatDay(request.endDate),
          endHalf: request.endHalf,
        },
        workingDates,
      );
      const year = getYear(startDate);
      const entry = usage.get(year) ?? { used: 0, pending: 0 };
      if (request.status === LeaveRequestStatus.APPROVED) {
        entry.used += halfDays;
      } else {
        entry.pending += halfDays;
      }
      usage.set(year, entry);
    }
    return usage;
  }

  async getWorkingDates(from: string, to: string): Promise<Set<string>> {
    const days = await this.calendar.getDays(from, to);
    return new Set(
      days.filter((day) => day.type === CalendarDayType.WORKING_DAY).map((day) => day.date),
    );
  }
}
