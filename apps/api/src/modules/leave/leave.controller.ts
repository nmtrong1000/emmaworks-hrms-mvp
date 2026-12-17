import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
import {
  AttachmentDownloadLinkDto,
  AttachmentUploadDto,
  CreateAttachmentUploadDto,
  CreateLeaveRequestDto,
  LeaveBalanceDto,
  LeaveBalanceParamsDto,
  LeaveBalanceQueryDto,
  LeaveDayCountDto,
  LeaveDayListDto,
  LeaveDaysQueryDto,
  LeavePeriodDto,
  LeaveRequestDto,
  LeaveRequestParamsDto,
  SaveAttachmentDto,
  ListLeaveRequestsQueryDto,
  RejectLeaveRequestDto,
  UpdateLeaveBalanceDto,
} from './dto/leave.dto';
import { LeaveCalendarMonthDto, LeaveCalendarMonthParamDto } from './dto/leave-calendar.dto';
import { EntitlementService } from './entitlement.service';
import { LeaveCalendarService } from './leave-calendar.service';
import { LeaveRequestService } from './leave-request.service';
import { LeaveTypeService } from './leave-type.service';
import {
  CreateLeaveTypeDto,
  LeaveTypeDto,
  ListLeaveTypesQueryDto,
  UpdateLeaveTypeDto,
} from './dto/leave-type.dto';

@ApiTags('leave')
@ApiBearerAuth()
@Controller()
export class LeaveController {
  constructor(
    private readonly entitlements: EntitlementService,
    private readonly requests: LeaveRequestService,
    private readonly leaveTypes: LeaveTypeService,
    private readonly calendar: LeaveCalendarService,
  ) {}

  @Get('leave-types')
  @Roles(Role.ADMIN, Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List leave types; staff see only the active ones' })
  @ApiPagedEnvelope(LeaveTypeDto)
  listLeaveTypes(
    @Query() query: ListLeaveTypesQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<LeaveTypeDto>> {
    return this.leaveTypes.list(query, user);
  }

  @Post('leave-types')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Add a leave type' })
  @ApiCreatedEnvelope(LeaveTypeDto)
  createLeaveType(
    @Body() body: CreateLeaveTypeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.create(body, user);
  }

  @Patch('leave-types/:id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Change a leave type' })
  @ApiOkEnvelope(LeaveTypeDto)
  updateLeaveType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLeaveTypeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.update(id, body, user);
  }

  @Post('leave-types/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Stop new requests of a leave type; annual leave stays active' })
  @ApiOkEnvelope(LeaveTypeDto)
  deactivateLeaveType(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.setActive(id, false, user);
  }

  @Post('leave-types/:id/activate')
  @HttpCode(HttpStatus.OK)
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Allow new requests of a leave type again' })
  @ApiOkEnvelope(LeaveTypeDto)
  activateLeaveType(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.setActive(id, true, user);
  }

  @Get('me/leave-balance')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your annual leave of a year' })
  @ApiOkEnvelope(LeaveBalanceDto)
  getOwnBalance(
    @Query() query: LeaveBalanceQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    return this.entitlements.getOwnBalance(user, query.year);
  }

  @Post('me/leave-day-count')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Count the working days of a request before sending it' })
  @ApiOkEnvelope(LeaveDayCountDto)
  countDays(
    @Body() body: LeavePeriodDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveDayCountDto> {
    return this.requests.countDays(body, user);
  }

  @Post('me/leave-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Ask HR for leave' })
  @ApiCreatedEnvelope(LeaveRequestDto)
  submit(
    @Body() body: CreateLeaveRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.requests.submit(body, user);
  }

  @Get('me/leave-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your leave requests' })
  @ApiPagedEnvelope(LeaveRequestDto)
  listOwn(
    @Query() query: ListLeaveRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    return this.requests.listOwn(query, user);
  }

  @Post('me/leave-requests/:id/cancel')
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
    return this.requests.cancelOwn(params.id, user);
  }

  @Post('me/leave-requests/:id/attachment-uploads')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get a form to upload a file for your leave request to S3' })
  @ApiCreatedEnvelope(AttachmentUploadDto)
  createAttachmentUpload(
    @Param() params: LeaveRequestParamsDto,
    @Body() body: CreateAttachmentUploadDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttachmentUploadDto> {
    return this.requests.createAttachmentUpload(params.id, body, user);
  }

  @Post('me/leave-requests/:id/attach')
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
    return this.requests.attach(params.id, body, user);
  }

  @Get('me/leave-requests/:id/attachment/download-url')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get a 5-minute link to the file of your leave request' })
  @ApiOkEnvelope(AttachmentDownloadLinkDto)
  createOwnDownloadLink(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AttachmentDownloadLinkDto> {
    return this.requests.createOwnDownloadLink(params.id, user);
  }

  @Get('leave-requests')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List leave requests' })
  @ApiPagedEnvelope(LeaveRequestDto)
  listAll(
    @Query() query: ListLeaveRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    return this.requests.listAll(query, user);
  }

  @Post('leave-requests/:id/approve')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a pending leave request' })
  @ApiOkEnvelope(LeaveRequestDto)
  approve(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.requests.approve(params.id, user);
  }

  @Post('leave-requests/:id/reject')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a pending leave request with a reason' })
  @ApiOkEnvelope(LeaveRequestDto)
  reject(
    @Param() params: LeaveRequestParamsDto,
    @Body() body: RejectLeaveRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.requests.reject(params.id, body, user);
  }

  @Post('leave-requests/:id/cancel')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an approved leave request; its days return to the balance' })
  @ApiOkEnvelope(LeaveRequestDto)
  cancelByHr(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.requests.cancelByHr(params.id, user);
  }

  @Get('leave-requests/:id/attachment/download-url')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get a 5-minute link to the file of a leave request' })
  @ApiOkEnvelope(AttachmentDownloadLinkDto)
  createDownloadLink(@Param() params: LeaveRequestParamsDto): Promise<AttachmentDownloadLinkDto> {
    return this.requests.createDownloadLinkForHr(params.id);
  }

  @Get('leave-days')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List approved leave on one day, for the daily attendance list' })
  @ApiOkEnvelope(LeaveDayListDto)
  listLeaveDays(@Query() query: LeaveDaysQueryDto): Promise<LeaveDayListDto> {
    return this.requests.listLeaveDays(query.date);
  }

  @Get('leave-calendar-months/:month')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({
    summary: 'Get who is off, the holidays, make-up working days and birthdays of a month',
  })
  @ApiOkEnvelope(LeaveCalendarMonthDto)
  getCalendarMonth(
    @Param() params: LeaveCalendarMonthParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveCalendarMonthDto> {
    return this.calendar.getMonth(params.month, user);
  }

  @Get('employees/:employeeId/leave-balances/:year')
  @Roles(Role.HR)
  @ApiOperation({ summary: "Get an employee's annual leave of a year" })
  @ApiOkEnvelope(LeaveBalanceDto)
  getEmployeeBalance(@Param() params: LeaveBalanceParamsDto): Promise<LeaveBalanceDto> {
    return this.entitlements.getEmployeeBalance(params.employeeId, params.year);
  }

  @Patch('employees/:employeeId/leave-balances/:year')
  @Roles(Role.HR)
  @ApiOperation({
    summary: 'Enter the remaining annual leave at go-live, until the first leave request',
  })
  @ApiOkEnvelope(LeaveBalanceDto)
  updateOpeningBalance(
    @Param() params: LeaveBalanceParamsDto,
    @Body() body: UpdateLeaveBalanceDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    return this.entitlements.updateOpeningBalance(params.employeeId, params.year, body, user);
  }
}
