import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { PrismaService } from '@api/common/database/prisma.service';
import { formatDay, getToday, parseDay } from '@api/common/datetime/date';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { EmployeeStatus, LeaveRequestStatus } from '@api/generated/prisma/enums';
import { WorkingCalendarService } from '@api/modules/administration/working-calendar.service';
import { EmployeesService } from '@api/modules/employees/employees.service';
import type { LeaveCalendarItemDto, LeaveCalendarMonthDto } from './dto/leave-calendar.dto';
import { isCalendarMonth, listMonthWeekDays } from './helpers/leave-calendar';
import { LeaveErrorCode } from './leave.errors';

@Injectable()
export class LeaveCalendarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workingCalendar: WorkingCalendarService,
    private readonly employees: EmployeesService,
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
      this.workingCalendar.getDays(from, to),
      this.listLeaves(from, to, user.role === Role.HR),
      this.employees.listActiveBirthdays(from, to),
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
