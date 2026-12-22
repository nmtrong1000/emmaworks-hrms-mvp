import { Injectable, NotFoundException } from '@nestjs/common';
import { canApprove } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import type { DatabaseClient } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  CalendarDayType,
  buildOverlapFilter,
  toCalendarDays,
} from '@api/common/datetime/calendar-day';
import {
  formatDay,
  formatHalfDays,
  formatOptionalDay,
  getToday,
  parseDay,
} from '@api/common/datetime/date';
import type { LeaveEntitlement } from '@api/generated/prisma/client';
import {
  ContractType,
  LeaveEntitlementSource,
  LeaveRequestStatus,
} from '@api/generated/prisma/enums';
import { countHalfDays, toHalfDays } from './helpers/leave-days';
import { type LeavePolicyValues, LeaveTypeQueries } from './leave-type.queries';
import { type LeaveProfile, LeaveProfileQueries } from './leave-profile.queries';
import { EntitlementStatus, type LeaveBalanceDto } from './dto/leave.dto';
import {
  calculateCarryOver,
  calculateEntitlement,
  calculateEntitlementUntil,
} from './helpers/entitlement';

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

export function getYear(day: string): number {
  return Number(day.slice(0, 4));
}

/** The columns of a row that the balance reads. */
interface BalanceRow {
  readonly year: number;
  readonly source: LeaveEntitlementSource;
  readonly entitledDays: { toString(): string };
  readonly carryOverCap: { toString(): string };
}

/**
 * Whether a saved row stays as it is: an opening balance, a past year (a new row would change
 * later carry-overs), or a row made for the same gender and official start date.
 */
export function keepsRow(
  profile: LeaveProfile,
  year: number,
  row: LeaveEntitlement | null,
): boolean {
  return (
    row !== null &&
    (row.source === LeaveEntitlementSource.OPENING_BALANCE ||
      year < getYear(getToday()) ||
      (row.gender === profile.gender &&
        formatOptionalDay(row.officialStartDate) === profile.officialStartDate))
  );
}

/** The calculated columns of a year's row, or null when the profile gives no entitlement. */
export function calculateRow(profile: LeaveProfile, year: number, policy: LeavePolicyValues) {
  const halfDays = calculateEntitlement(profile, year, policy);
  if (halfDays === null) {
    return null;
  }
  return {
    entitledDays: formatHalfDays(halfDays),
    source: LeaveEntitlementSource.CALCULATED,
    carryOverCap: formatHalfDays(policy.carryOverCapHalfDays),
    gender: profile.gender,
    officialStartDate:
      profile.officialStartDate === null ? null : parseDay(profile.officialStartDate),
  };
}

/**
 * A year's row as the next save would leave it: the saved row when it fits, otherwise calculated
 * with the policy of now. Rows are saved only when the policy changes, on 1 January and for an
 * opening balance, so a row not saved yet follows the policy of now.
 */
function readRow(
  profile: LeaveProfile,
  year: number,
  policy: LeavePolicyValues,
  saved: LeaveEntitlement | null,
): BalanceRow | null {
  if (saved !== null && keepsRow(profile, year, saved)) {
    return saved;
  }
  const calculated = calculateRow(profile, year, policy);
  return calculated === null ? null : { year, ...calculated };
}

@Injectable()
export class EntitlementQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly leaveProfileQueries: LeaveProfileQueries,
    private readonly leaveTypeQueries: LeaveTypeQueries,
  ) {}

  async getOwnBalance(
    user: CurrentUser,
    year: number = getYear(getToday()),
  ): Promise<LeaveBalanceDto> {
    const employeeId = await findOwnEmployeeId(this.prisma, user);
    const profile = employeeId === null ? null : await this.leaveProfileQueries.find(employeeId);
    if (profile === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return this.getBalanceDto(profile, year, false);
  }

  async getEmployeeBalance(
    employeeId: string,
    year: number,
    user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    const profile = await this.requireProfile(employeeId);
    const approver = await getApprover(this.prisma, user);
    return this.getBalanceDto(profile, year, canApprove(approver, employeeId));
  }

  async requireProfile(employeeId: string): Promise<LeaveProfile> {
    const profile = await this.leaveProfileQueries.find(employeeId);
    if (profile === null) {
      throw new NotFoundException('No such employee');
    }
    return profile;
  }

  async getBalanceDto(
    profile: LeaveProfile,
    year: number,
    canEnterOpening: boolean,
  ): Promise<LeaveBalanceDto> {
    const balance = await this.getBalance(this.prisma, profile, year);
    const editable = canEnterOpening && (await this.isOpeningBalanceEditable(profile, year));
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
   * Reads the saved rows up to the year, and saves nothing. From the current year on, the year is
   * worked out as `readRow` gives it; so is the year before while it has not ended, for a balance
   * of next year. A year that has ended uses its saved row only: 1 January saves it.
   */
  async getBalance(client: DatabaseClient, profile: LeaveProfile, year: number): Promise<Balance> {
    const saved = await client.leaveEntitlement.findMany({
      where: { employeeId: profile.id, year: { lte: year } },
      orderBy: { year: 'asc' },
    });
    const savedOf = (each: number) => saved.find((row) => row.year === each) ?? null;
    const policy = await this.leaveTypeQueries.getPolicyValues();
    if (year < getYear(getToday())) {
      return this.sumUp(client, profile, year, policy, saved);
    }
    const current = readRow(profile, year, policy, savedOf(year));
    if (current === null) {
      return NOT_CALCULATED(year);
    }
    const previous =
      year - 1 >= getYear(getToday())
        ? readRow(profile, year - 1, policy, savedOf(year - 1))
        : savedOf(year - 1);
    const rows = [
      ...saved.filter((row) => row.year < year - 1),
      ...(previous === null ? [] : [previous]),
      current,
    ];
    return this.sumUp(client, profile, year, policy, rows);
  }

  private async sumUp(
    client: DatabaseClient,
    profile: LeaveProfile,
    year: number,
    policy: LeavePolicyValues,
    rows: readonly BalanceRow[],
  ): Promise<Balance> {
    if (rows.at(-1)?.year !== year) {
      return NOT_CALCULATED(year);
    }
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

  async isOpeningBalanceEditable(profile: LeaveProfile, year: number): Promise<boolean> {
    if (year !== getYear(getToday()) || profile.contractType === ContractType.PROBATION) {
      return false;
    }
    const requests = await this.prisma.leaveRequest.count({ where: { employeeId: profile.id } });
    return requests === 0;
  }

  private async countAnnualUsage(
    client: DatabaseClient,
    employeeId: string,
    firstYear: number,
    lastYear: number,
  ): Promise<Map<number, { used: number; pending: number }>> {
    const annual = await this.leaveTypeQueries.findAnnualType();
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
    const entries = await this.prisma.workingCalendarEntry.findMany({
      where: buildOverlapFilter(from, to),
    });
    return new Set(
      toCalendarDays(entries, from, to)
        .filter((day) => day.type === CalendarDayType.WORKING_DAY)
        .map((day) => day.date),
    );
  }
}
