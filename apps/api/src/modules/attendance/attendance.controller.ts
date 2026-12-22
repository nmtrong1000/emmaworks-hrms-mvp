import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Patch,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type CurrentUser, LoggedInUser } from '@api/common/auth/current-user';
import { ROLES } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import type { Paged } from '@api/common/http/paged';
import { ApiOkEnvelope, ApiPagedEnvelope } from '@api/common/openapi/api-envelope.decorators';
import { AttendanceService } from './attendance.service';
import { CorrectionRequestService } from './correction-request.service';
import { OvertimeRequestService } from './overtime-request.service';
import { TimesheetQueries } from './timesheet.queries';
import {
  AttendanceDayDto,
  AttendanceDayParamDto,
  CorrectAttendanceDayDto,
  DailyAttendanceItemDto,
  ListDailyAttendanceQueryDto,
  MonthParamDto,
} from './dto/attendance.dto';
import {
  CorrectionRequestDto,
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
import { AttendanceQueries } from './attendance.queries';
import { CorrectionRequestQueries } from './correction-request.queries';
import { OvertimeRequestQueries } from './overtime-request.queries';

@ApiTags('attendance')
@ApiBearerAuth()
@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendance: AttendanceService,
    private readonly corrections: CorrectionRequestService,
    private readonly overtime: OvertimeRequestService,
    private readonly timesheetQueries: TimesheetQueries,
    private readonly attendanceQueries: AttendanceQueries,
    private readonly correctionRequestQueries: CorrectionRequestQueries,
    private readonly overtimeRequestQueries: OvertimeRequestQueries,
  ) {}

  @Get('days')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the attendance of every employee on one day' })
  @ApiPagedEnvelope(DailyAttendanceItemDto)
  listDay(
    @Query() query: ListDailyAttendanceQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<DailyAttendanceItemDto>> {
    return this.attendanceQueries.listDay(query, user);
  }

  @Patch('days/:employeeId/:date')
  @Roles(ROLES.HR, ROLES.MANAGER)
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

  @Get('correction-requests')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List attendance correction requests for HR' })
  @ApiPagedEnvelope(CorrectionRequestDto)
  listCorrections(
    @Query() query: ListCorrectionRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    return this.correctionRequestQueries.listAll(query, user);
  }

  @Post('correction-requests/:id/approve')
  @Roles(ROLES.HR, ROLES.MANAGER)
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
  @Roles(ROLES.HR, ROLES.MANAGER)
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

  @Get('overtime-requests')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List overtime requests for HR' })
  @ApiPagedEnvelope(OvertimeRequestDto)
  listOvertime(
    @Query() query: ListOvertimeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    return this.overtimeRequestQueries.listAll(query, user);
  }

  @Post('overtime-requests/:id/approve')
  @Roles(ROLES.HR, ROLES.MANAGER)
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
  @Roles(ROLES.HR, ROLES.MANAGER)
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
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the timesheet of every employee for a month' })
  @ApiPagedEnvelope(TimesheetDto)
  listTimesheets(@Query() query: ListTimesheetsQueryDto): Promise<Paged<TimesheetDto>> {
    return this.timesheetQueries.list(query);
  }

  @Get('timesheet-months/:month')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get what is left to settle before a month can be exported' })
  @ApiOkEnvelope(TimesheetMonthDto)
  getTimesheetMonth(@Param() params: MonthParamDto): Promise<TimesheetMonthDto> {
    return this.timesheetQueries.getMonth(params.month);
  }

  @Get('timesheets/:employeeId/:month')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get the timesheet of an employee with each day of the month' })
  @ApiOkEnvelope(EmployeeTimesheetDto)
  getEmployeeTimesheet(
    @Param() params: TimesheetParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeTimesheetDto> {
    return this.timesheetQueries.getOfEmployee(params.employeeId, params.month, user);
  }
}
