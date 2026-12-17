import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type CurrentUser, LoggedInUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import type { Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import { AttendanceService } from './attendance.service';
import { CorrectionRequestService } from './correction-request.service';
import { OvertimeRequestService } from './overtime-request.service';
import { TimesheetService } from './timesheet.service';
import {
  AttendanceDayDto,
  AttendanceDayParamDto,
  CorrectAttendanceDayDto,
  AttendanceMonthDto,
  DailyAttendanceItemDto,
  ListDailyAttendanceQueryDto,
  MonthParamDto,
} from './dto/attendance.dto';
import {
  CorrectionRequestDto,
  CreateCorrectionRequestDto,
  CreateOvertimeRequestDto,
  ListCorrectionRequestsQueryDto,
  ListOvertimeRequestsQueryDto,
  OvertimeRequestDto,
  RejectRequestDto,
} from './dto/requests.dto';
import {
  EmployeeTimesheetDto,
  ListTimesheetsQueryDto,
  TimesheetDto,
  TimesheetMonthDto,
  TimesheetParamDto,
} from './dto/timesheet.dto';

@ApiTags('attendance')
@ApiBearerAuth()
@Controller()
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly corrections: CorrectionRequestService,
    private readonly overtime: OvertimeRequestService,
    private readonly timesheets: TimesheetService,
  ) {}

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
  listDay(
    @Query() query: ListDailyAttendanceQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<DailyAttendanceItemDto>> {
    return this.attendance.listDay(query, user);
  }

  @Put('employees/:employeeId/attendance-days/:date')
  @Roles(Role.HR)
  @ApiOperation({
    summary: 'Set the check-in and check-out of an employee day, with a note for the audit log',
  })
  @ApiOkEnvelope(AttendanceDayDto)
  correctDay(
    @Param() params: AttendanceDayParamDto,
    @Body() body: CorrectAttendanceDayDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttendanceDayDto> {
    return this.attendance.correctDay(params.employeeId, params.date, body, user);
  }

  @Post('me/correction-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Ask HR to correct your attendance' })
  @ApiCreatedEnvelope(CorrectionRequestDto)
  submitCorrection(
    @Body() body: CreateCorrectionRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    return this.corrections.submit(body, user);
  }

  @Get('me/correction-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your attendance correction requests' })
  @ApiPagedEnvelope(CorrectionRequestDto)
  listOwnCorrections(
    @Query() query: ListCorrectionRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    return this.corrections.listOwn(query, user);
  }

  @Post('me/correction-requests/:id/cancel')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel your pending attendance correction request' })
  @ApiOkEnvelope(CorrectionRequestDto)
  cancelCorrection(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    return this.corrections.cancel(id, user);
  }

  @Get('correction-requests')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List attendance correction requests for HR' })
  @ApiPagedEnvelope(CorrectionRequestDto)
  listCorrections(
    @Query() query: ListCorrectionRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    return this.corrections.listAll(query, user);
  }

  @Post('correction-requests/:id/approve')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve an attendance correction request' })
  @ApiOkEnvelope(CorrectionRequestDto)
  approveCorrection(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    return this.corrections.approve(id, user);
  }

  @Post('correction-requests/:id/reject')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject an attendance correction request with a reason' })
  @ApiOkEnvelope(CorrectionRequestDto)
  rejectCorrection(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RejectRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    return this.corrections.reject(id, body, user);
  }

  @Post('me/overtime-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Register overtime for HR approval' })
  @ApiCreatedEnvelope(OvertimeRequestDto)
  submitOvertime(
    @Body() body: CreateOvertimeRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<OvertimeRequestDto> {
    return this.overtime.submit(body, user);
  }

  @Get('me/overtime-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your overtime requests' })
  @ApiPagedEnvelope(OvertimeRequestDto)
  listOwnOvertime(
    @Query() query: ListOvertimeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    return this.overtime.listOwn(query, user);
  }

  @Post('me/overtime-requests/:id/cancel')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel your pending overtime request' })
  @ApiOkEnvelope(OvertimeRequestDto)
  cancelOvertime(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<OvertimeRequestDto> {
    return this.overtime.cancel(id, user);
  }

  @Get('overtime-requests')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List overtime requests for HR' })
  @ApiPagedEnvelope(OvertimeRequestDto)
  listOvertime(
    @Query() query: ListOvertimeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    return this.overtime.listAll(query, user);
  }

  @Post('overtime-requests/:id/approve')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve an overtime request' })
  @ApiOkEnvelope(OvertimeRequestDto)
  approveOvertime(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<OvertimeRequestDto> {
    return this.overtime.approve(id, user);
  }

  @Post('overtime-requests/:id/reject')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject an overtime request with a reason' })
  @ApiOkEnvelope(OvertimeRequestDto)
  rejectOvertime(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RejectRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<OvertimeRequestDto> {
    return this.overtime.reject(id, body, user);
  }

  @Get('timesheets')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List the timesheet of every employee for a month' })
  @ApiPagedEnvelope(TimesheetDto)
  listTimesheets(@Query() query: ListTimesheetsQueryDto): Promise<Paged<TimesheetDto>> {
    return this.timesheets.list(query);
  }

  @Get('timesheet-months/:month')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get what is left to settle before a month can be exported' })
  @ApiOkEnvelope(TimesheetMonthDto)
  getTimesheetMonth(@Param() params: MonthParamDto): Promise<TimesheetMonthDto> {
    return this.timesheets.getMonth(params.month);
  }

  @Get('employees/:employeeId/timesheets/:month')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get the timesheet of an employee with each day of the month' })
  @ApiOkEnvelope(EmployeeTimesheetDto)
  getEmployeeTimesheet(
    @Param() params: TimesheetParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeTimesheetDto> {
    return this.timesheets.getOfEmployee(params.employeeId, params.month, user);
  }

  @Get('me/timesheets/:month')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your timesheet for a month' })
  @ApiOkEnvelope(TimesheetDto)
  getOwnTimesheet(
    @Param() params: MonthParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<TimesheetDto> {
    return this.timesheets.getOwn(user, params.month);
  }
}
