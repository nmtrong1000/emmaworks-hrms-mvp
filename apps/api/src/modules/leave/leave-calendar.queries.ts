import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { EmployeeStatus, LeaveRequestStatus } from '@api/generated/prisma/enums';
import type { LeaveCalendarItemDto, LeaveCalendarMonthDto } from './dto/leave-calendar.dto';
import { isCalendarMonth, listMonthWeekDays } from './helpers/leave-calendar';
import { LeaveErrorCode } from './leave.errors';
import { WorkingCalendarQueries } from '@api/modules/administration/working-calendar.queries';
import { EmployeesQueries } from '@api/modules/employees/employees.queries';

@Injectable()
export class LeaveCalendarQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workingCalendarQueries: WorkingCalendarQueries,
    private readonly employeesQueries: EmployeesQueries,
  ) {}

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
    const [days, leaves, birthdays] = await Promise.all([
      this.workingCalendarQueries.getDays(from, to),
      this.listLeaves(from, to, user.role === Role.HR),
      this.employeesQueries.listActiveBirthdays(from, to),
    ]);
    return { month, days, leaves, birthdays };
  }

  private async listLeaves(
    from: string,
    to: string,
    withType: boolean,
  ): Promise<LeaveCalendarItemDto[]> {
    const requests = await this.prisma.leaveRequest.findMany({
      where: {
        status: LeaveRequestStatus.APPROVED,
        startDate: { lte: parseDay(to) },
        endDate: { gte: parseDay(from) },
        employee: { status: EmployeeStatus.ACTIVE },
      },
      select: {
        id: true,
        startDate: true,
        endDate: true,
        employee: { select: { fullName: true } },
        leaveType: { select: { name: true, color: true } },
      },
      orderBy: [{ startDate: 'asc' }, { employee: { fullName: 'asc' } }, { id: 'asc' }],
    });
    return requests.map((request) => ({
      leaveRequestId: request.id,
      employeeName: request.employee.fullName,
      startDate: formatDay(request.startDate),
      endDate: formatDay(request.endDate),
      leaveType: withType ? request.leaveType : null,
    }));
  }
}
