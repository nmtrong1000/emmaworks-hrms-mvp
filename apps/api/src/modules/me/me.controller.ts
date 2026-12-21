import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { LoggedInUser, type CurrentUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import type { Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import { AttendanceService } from '@api/modules/attendance/attendance.service';
import { CorrectionRequestService } from '@api/modules/attendance/correction-request.service';
import {
  AttendanceDayDto,
  AttendanceMonthDto,
  MonthParamDto,
} from '@api/modules/attendance/dto/attendance.dto';
import {
  CorrectionRequestDto,
  CreateCorrectionRequestDto,
  CreateOvertimeRequestDto,
  ListCorrectionRequestsQueryDto,
  ListOvertimeRequestsQueryDto,
  OvertimeRequestDto,
} from '@api/modules/attendance/dto/requests.dto';
import { TimesheetDto } from '@api/modules/attendance/dto/timesheet.dto';
import { OvertimeRequestService } from '@api/modules/attendance/overtime-request.service';
import { TimesheetQueries } from '@api/modules/attendance/timesheet.queries';
import {
  DownloadLinkDto,
  EmployeeDocumentDto,
  ListDocumentsQueryDto,
} from '@api/modules/employees/dto/employee-document.dto';
import { OwnProfileDto } from '@api/modules/employees/dto/employee.dto';
import {
  CreateProfileChangeRequestDto,
  ListProfileChangeRequestsQueryDto,
  ProfileChangeRequestDto,
} from '@api/modules/employees/dto/profile-change-request.dto';
import { ProfileChangeRequestService } from '@api/modules/employees/profile-change-request.service';
import {
  AttachmentDownloadLinkDto,
  AttachmentUploadDto,
  CreateAttachmentUploadDto,
  CreateLeaveRequestDto,
  LeaveBalanceDto,
  LeaveBalanceQueryDto,
  LeaveDayCountDto,
  LeavePeriodDto,
  LeaveRequestDto,
  LeaveRequestParamsDto,
  ListLeaveRequestsQueryDto,
  SaveAttachmentDto,
} from '@api/modules/leave/dto/leave.dto';
import { LeaveRequestService } from '@api/modules/leave/leave-request.service';
import { MeDto } from './dto/me.dto';
import { EmployeesQueries } from '@api/modules/employees/employees.queries';
import { EmployeeDocumentQueries } from '@api/modules/employees/employee-document.queries';
import { ProfileChangeRequestQueries } from '@api/modules/employees/profile-change-request.queries';
import { AttendanceQueries } from '@api/modules/attendance/attendance.queries';
import { CorrectionRequestQueries } from '@api/modules/attendance/correction-request.queries';
import { OvertimeRequestQueries } from '@api/modules/attendance/overtime-request.queries';
import { LeaveRequestQueries } from '@api/modules/leave/leave-request.queries';
import { EntitlementQueries } from '@api/modules/leave/entitlement.queries';

/** The routes of the logged-in user's own data. The modules that own the data keep the rules. */
@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly profileChanges: ProfileChangeRequestService,
    private readonly attendance: AttendanceService,
    private readonly corrections: CorrectionRequestService,
    private readonly overtime: OvertimeRequestService,
    private readonly timesheetQueries: TimesheetQueries,
    private readonly leaveRequests: LeaveRequestService,
    private readonly employeesQueries: EmployeesQueries,
    private readonly employeeDocumentQueries: EmployeeDocumentQueries,
    private readonly profileChangeRequestQueries: ProfileChangeRequestQueries,
    private readonly attendanceQueries: AttendanceQueries,
    private readonly correctionRequestQueries: CorrectionRequestQueries,
    private readonly overtimeRequestQueries: OvertimeRequestQueries,
    private readonly leaveRequestQueries: LeaveRequestQueries,
    private readonly entitlementQueries: EntitlementQueries,
  ) {}

  @Get()
  @Roles(Role.ADMIN, Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: "Get the logged-in user's id and role" })
  @ApiOkEnvelope(MeDto)
  get(@LoggedInUser() user: CurrentUser): MeDto {
    return { id: user.id, role: user.role };
  }

  @Get('profile')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your own employee profile' })
  @ApiOkEnvelope(OwnProfileDto)
  getOwnProfile(@LoggedInUser() user: CurrentUser): Promise<OwnProfileDto> {
    return this.employeesQueries.getOwnProfile(user);
  }

  @Get('documents')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List the documents on your own profile' })
  @ApiPagedEnvelope(EmployeeDocumentDto)
  listOwnDocuments(
    @Query() query: ListDocumentsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<EmployeeDocumentDto>> {
    return this.employeeDocumentQueries.listOwnDocuments(user, query);
  }

  @Get('documents/:documentId/download-url')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get a 5-minute link to download one of your documents' })
  @ApiOkEnvelope(DownloadLinkDto)
  getOwnDownloadLink(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DownloadLinkDto> {
    return this.employeeDocumentQueries.createOwnDownloadLink(user, documentId);
  }

  @Get('profile-change-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your own profile change requests' })
  @ApiPagedEnvelope(ProfileChangeRequestDto)
  listOwnRequests(
    @Query() query: ListProfileChangeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    return this.profileChangeRequestQueries.listOwnRequests(query, user);
  }

  @Post('profile-change-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Ask HR to change some of your personal details' })
  @ApiCreatedEnvelope(ProfileChangeRequestDto)
  submitRequest(
    @Body() body: CreateProfileChangeRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    return this.profileChanges.submitRequest(body, user);
  }

  @Post('profile-change-requests/:id/cancel')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel your pending profile change request' })
  @ApiOkEnvelope(ProfileChangeRequestDto)
  cancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    return this.profileChanges.cancelRequest(id, user);
  }

  @Post('attendance/check-in')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check in now; the first check-in of the day counts' })
  @ApiOkEnvelope(AttendanceDayDto)
  checkIn(@LoggedInUser() user: CurrentUser): Promise<AttendanceDayDto> {
    return this.attendance.checkIn(user);
  }

  @Post('attendance/check-out')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Check out now; the last check-out of the day counts' })
  @ApiOkEnvelope(AttendanceDayDto)
  checkOut(@LoggedInUser() user: CurrentUser): Promise<AttendanceDayDto> {
    return this.attendance.checkOut(user);
  }

  @Get('attendance/today')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your attendance today' })
  @ApiOkEnvelope(AttendanceDayDto)
  getOwnToday(@LoggedInUser() user: CurrentUser): Promise<AttendanceDayDto> {
    return this.attendanceQueries.getOwnToday(user);
  }

  @Get('attendance-months/:month')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your attendance for each day of a month, up to today' })
  @ApiOkEnvelope(AttendanceMonthDto)
  getOwnMonth(
    @Param() params: MonthParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttendanceMonthDto> {
    return this.attendanceQueries.getOwnMonth(user, params.month);
  }

  @Post('correction-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Ask HR to correct your attendance' })
  @ApiCreatedEnvelope(CorrectionRequestDto)
  submitCorrection(
    @Body() body: CreateCorrectionRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CorrectionRequestDto> {
    return this.corrections.submit(body, user);
  }

  @Get('correction-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your attendance correction requests' })
  @ApiPagedEnvelope(CorrectionRequestDto)
  listOwnCorrections(
    @Query() query: ListCorrectionRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<CorrectionRequestDto>> {
    return this.correctionRequestQueries.listOwn(query, user);
  }

  @Post('correction-requests/:id/cancel')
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

  @Post('overtime-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Register overtime for HR approval' })
  @ApiCreatedEnvelope(OvertimeRequestDto)
  submitOvertime(
    @Body() body: CreateOvertimeRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<OvertimeRequestDto> {
    return this.overtime.submit(body, user);
  }

  @Get('overtime-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your overtime requests' })
  @ApiPagedEnvelope(OvertimeRequestDto)
  listOwnOvertime(
    @Query() query: ListOvertimeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<OvertimeRequestDto>> {
    return this.overtimeRequestQueries.listOwn(query, user);
  }

  @Post('overtime-requests/:id/cancel')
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

  @Get('timesheets/:month')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your timesheet for a month' })
  @ApiOkEnvelope(TimesheetDto)
  getOwnTimesheet(
    @Param() params: MonthParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<TimesheetDto> {
    return this.timesheetQueries.getOwn(user, params.month);
  }

  @Get('leave-balance')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your annual leave of a year' })
  @ApiOkEnvelope(LeaveBalanceDto)
  getOwnBalance(
    @Query() query: LeaveBalanceQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    return this.entitlementQueries.getOwnBalance(user, query.year);
  }

  @Post('leave-day-count')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Count the working days of a request before sending it' })
  @ApiOkEnvelope(LeaveDayCountDto)
  countDays(
    @Body() body: LeavePeriodDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveDayCountDto> {
    return this.leaveRequestQueries.countDays(body, user);
  }

  @Post('leave-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Ask HR for leave' })
  @ApiCreatedEnvelope(LeaveRequestDto)
  submit(
    @Body() body: CreateLeaveRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.leaveRequests.submit(body, user);
  }

  @Get('leave-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your leave requests' })
  @ApiPagedEnvelope(LeaveRequestDto)
  listOwn(
    @Query() query: ListLeaveRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    return this.leaveRequestQueries.listOwn(query, user);
  }

  @Post('leave-requests/:id/cancel')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cancel your pending leave request, or an approved one before its start date',
  })
  @ApiOkEnvelope(LeaveRequestDto)
  cancelOwn(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.leaveRequests.cancelOwn(params.id, user);
  }

  @Post('leave-requests/:id/attachment-uploads')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get a form to upload a file for your leave request to S3' })
  @ApiCreatedEnvelope(AttachmentUploadDto)
  createAttachmentUpload(
    @Param() params: LeaveRequestParamsDto,
    @Body() body: CreateAttachmentUploadDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttachmentUploadDto> {
    return this.leaveRequests.createAttachmentUpload(params.id, body, user);
  }

  @Post('leave-requests/:id/attach')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({
    summary: 'Attach an uploaded file to your leave request; it replaces the file there',
  })
  @ApiOkEnvelope(LeaveRequestDto)
  attach(
    @Param() params: LeaveRequestParamsDto,
    @Body() body: SaveAttachmentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.leaveRequests.attach(params.id, body, user);
  }

  @Get('leave-requests/:id/attachment/download-url')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get a 5-minute link to the file of your leave request' })
  @ApiOkEnvelope(AttachmentDownloadLinkDto)
  createOwnDownloadLink(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttachmentDownloadLinkDto> {
    return this.leaveRequestQueries.createOwnDownloadLink(params.id, user);
  }
}
