import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { hasHrPermissions } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { buildOverlapFilter, toCalendarDays } from '@api/common/datetime/calendar-day';
import { formatDay, getToday } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { EmployeeStatus, LeaveRequestStatus } from '@api/generated/prisma/enums';
import type { LeaveCalendarItemDto, LeaveCalendarMonthDto } from './dto/leave-calendar.dto';
import { listBirthdays } from './helpers/birthday';
import { isCalendarMonth, listMonthWeekDays } from './helpers/leave-calendar';
import { LeaveErrorCode } from './leave.errors';

@Injectable()
export class LeaveCalendarQueries {
  constructor(private readonly prisma: PrismaService) {}

  async getMonth(month: string, user: CurrentUser): Promise<LeaveCalendarMonthDto> {
    if (!isCalendarMonth(month, getToday())) {
      throw new BusinessException(
        LeaveErrorCode.CALENDAR_OUT_OF_RANGE,
        'The leave calendar runs from last year to next year',
      );
    }
    const dates = listMonthWeekDays(month);
    const from = dates[0];
    const to = dates[dates.length - 1];
    const isHr = hasHrPermissions(user.role);
    const [entries, leaves, birthdays] = await Promise.all([
      this.prisma.workingCalendarEntry.findMany({ where: buildOverlapFilter(from, to) }),
      this.listLeaves(from, to, isHr),
      this.listBirthdays(from, to, isHr),
    ]);
    return { month, days: toCalendarDays(entries, from, to), leaves, birthdays };
  }

  private async listLeaves(
    from: string,
    to: string,
    isHr: boolean,
  ): Promise<LeaveCalendarItemDto[]> {
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        status: LeaveRequestStatus.APPROVED,
        ...buildOverlapFilter(from, to),
        employee: { status: EmployeeStatus.ACTIVE },
      },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        employee: { select: { fullName: true, departmentId: true, positionId: true } },
        leaveType: { select: { name: true, color: true } },
      },
      orderBy: [{ startDate: 'asc' }, { employee: { fullName: 'asc' } }, { id: 'asc' }],
    });
    return requests.map((request) => ({
      leaveRequestId: request.id,
      employeeName: request.employee.fullName,
      departmentId: isHr ? request.employee.departmentId : null,
      positionId: isHr ? request.employee.positionId : null,
      startDate: formatDay(request.startDate),
      endDate: formatDay(request.endDate),
      leaveType: isHr ? request.leaveType : null,
    }));
  }

  private async listBirthdays(
    from: string,
    to: string,
    isHr: boolean,
  ): Promise<LeaveCalendarMonthDto['birthdays']> {
    const employees = await this.prisma.employee.findMany({
      where: { status: EmployeeStatus.ACTIVE, dateOfBirth: { not: null } },
      select: { fullName: true, dateOfBirth: true, departmentId: true, positionId: true },
      orderBy: { fullName: 'asc' },
    });
    return employees
      .flatMap(({ fullName, dateOfBirth, departmentId, positionId }) =>
        dateOfBirth === null
          ? []
          : listBirthdays(formatDay(dateOfBirth), from, to).map((date) => ({
              date,
              employeeName: fullName,
              departmentId: isHr ? departmentId : null,
              positionId: isHr ? positionId : null,
            })),
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }
}
