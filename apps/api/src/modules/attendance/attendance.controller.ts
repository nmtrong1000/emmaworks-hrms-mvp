import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type CurrentUser, LoggedInUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import type { Paged } from '@api/common/http/paged';
import { ApiOkEnvelope, ApiPagedEnvelope } from '@api/common/openapi/api-envelope.decorators';
import { AttendanceService } from './attendance.service';
import {
  AttendanceDayDto,
  AttendanceMonthDto,
  DailyAttendanceItemDto,
  ListDailyAttendanceQueryDto,
  MonthParamDto,
} from './dto/attendance.dto';

/** Check-in, check-out, own attendance and the daily list (BRD 4.2, 4.5). */
@ApiTags('attendance')
@ApiBearerAuth()
@Controller()
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Post('me/attendance/check-in')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check in now; the first check-in of the day counts' })
  @ApiOkEnvelope(AttendanceDayDto)
  checkIn(@LoggedInUser() user: CurrentUser): Promise<AttendanceDayDto> {
    return this.attendance.checkIn(user);
  }

  @Post('me/attendance/check-out')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check out now; the last check-out of the day counts' })
  @ApiOkEnvelope(AttendanceDayDto)
  checkOut(@LoggedInUser() user: CurrentUser): Promise<AttendanceDayDto> {
    return this.attendance.checkOut(user);
  }

  @Get('me/attendance/today')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your attendance today' })
  @ApiOkEnvelope(AttendanceDayDto)
  getOwnToday(@LoggedInUser() user: CurrentUser): Promise<AttendanceDayDto> {
    return this.attendance.getOwnToday(user);
  }

  @Get('me/attendance-months/:month')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your attendance for each day of a month, up to today' })
  @ApiOkEnvelope(AttendanceMonthDto)
  getOwnMonth(
    @Param() params: MonthParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttendanceMonthDto> {
    return this.attendance.getOwnMonth(user, params.month);
  }

  @Get('attendance-days')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List the attendance of every employee on one day' })
  @ApiPagedEnvelope(DailyAttendanceItemDto)
  listDay(@Query() query: ListDailyAttendanceQueryDto): Promise<Paged<DailyAttendanceItemDto>> {
    return this.attendance.listDay(query);
  }
}
