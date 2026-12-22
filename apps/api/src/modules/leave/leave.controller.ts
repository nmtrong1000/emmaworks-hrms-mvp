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
import { ROLES } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import type { Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import {
  AttachmentDownloadLinkDto,
  LeaveBalanceDto,
  LeaveBalanceParamsDto,
  LeaveDayListDto,
  LeaveDaysQueryDto,
  LeaveRequestDto,
  LeaveRequestParamsDto,
  ListLeaveRequestsQueryDto,
  RejectLeaveRequestDto,
  UpdateLeaveBalanceDto,
} from './dto/leave.dto';
import { LeaveCalendarMonthDto, LeaveCalendarMonthParamDto } from './dto/leave-calendar.dto';
import { EntitlementService } from './entitlement.service';
import { LeaveCalendarQueries } from './leave-calendar.queries';
import { LeaveRequestService } from './leave-request.service';
import { LeaveTypeService } from './leave-type.service';
import {
  CreateLeaveTypeDto,
  LeaveTypeDto,
  ListLeaveTypesQueryDto,
  UpdateLeaveTypeDto,
} from './dto/leave-type.dto';
import { LeaveTypeQueries } from './leave-type.queries';
import { LeaveRequestQueries } from './leave-request.queries';
import { EntitlementQueries } from './entitlement.queries';

@ApiTags('leave')
@ApiBearerAuth()
@Controller('leave')
export class LeaveController {
  constructor(
    private readonly entitlements: EntitlementService,
    private readonly requests: LeaveRequestService,
    private readonly leaveTypes: LeaveTypeService,
    private readonly leaveCalendarQueries: LeaveCalendarQueries,
    private readonly leaveTypeQueries: LeaveTypeQueries,
    private readonly leaveRequestQueries: LeaveRequestQueries,
    private readonly entitlementQueries: EntitlementQueries,
  ) {}

  @Get('types')
  @Roles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE)
  @ApiOperation({ summary: 'List leave types; staff see only the active ones' })
  @ApiPagedEnvelope(LeaveTypeDto)
  listLeaveTypes(
    @Query() query: ListLeaveTypesQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<LeaveTypeDto>> {
    return this.leaveTypeQueries.list(query, user);
  }

  @Post('types')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Add a leave type' })
  @ApiCreatedEnvelope(LeaveTypeDto)
  createLeaveType(
    @Body() body: CreateLeaveTypeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.create(body, user);
  }

  @Patch('types/:id')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Change a leave type' })
  @ApiOkEnvelope(LeaveTypeDto)
  updateLeaveType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateLeaveTypeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.update(id, body, user);
  }

  @Post('types/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Stop new requests of a leave type; annual leave stays active' })
  @ApiOkEnvelope(LeaveTypeDto)
  deactivateLeaveType(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.setActive(id, false, user);
  }

  @Post('types/:id/activate')
  @HttpCode(HttpStatus.OK)
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Allow new requests of a leave type again' })
  @ApiOkEnvelope(LeaveTypeDto)
  activateLeaveType(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveTypeDto> {
    return this.leaveTypes.setActive(id, true, user);
  }

  @Get('requests')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List leave requests' })
  @ApiPagedEnvelope(LeaveRequestDto)
  listAll(
    @Query() query: ListLeaveRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<LeaveRequestDto>> {
    return this.leaveRequestQueries.listAll(query, user);
  }

  @Post('requests/:id/approve')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a pending leave request' })
  @ApiOkEnvelope(LeaveRequestDto)
  approve(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.requests.approve(params.id, user);
  }

  @Post('requests/:id/reject')
  @Roles(ROLES.HR, ROLES.MANAGER)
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

  @Post('requests/:id/cancel')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel an approved leave request; its days return to the balance' })
  @ApiOkEnvelope(LeaveRequestDto)
  cancelByHr(
    @Param() params: LeaveRequestParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveRequestDto> {
    return this.requests.cancelByHr(params.id, user);
  }

  @Get('requests/:id/attachment/download-url')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute link to the file of a leave request' })
  @ApiOkEnvelope(AttachmentDownloadLinkDto)
  createDownloadLink(@Param() params: LeaveRequestParamsDto): Promise<AttachmentDownloadLinkDto> {
    return this.leaveRequestQueries.createDownloadLinkForHr(params.id);
  }

  @Get('days')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List approved leave on one day, for the daily attendance list' })
  @ApiOkEnvelope(LeaveDayListDto)
  listLeaveDays(@Query() query: LeaveDaysQueryDto): Promise<LeaveDayListDto> {
    return this.leaveRequestQueries.listLeaveDays(query.date);
  }

  @Get('calendar-months/:month')
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE)
  @ApiOperation({
    summary: 'Get who is off, the holidays, make-up working days and birthdays of a month',
  })
  @ApiOkEnvelope(LeaveCalendarMonthDto)
  getCalendarMonth(
    @Param() params: LeaveCalendarMonthParamDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveCalendarMonthDto> {
    return this.leaveCalendarQueries.getMonth(params.month, user);
  }

  @Get('balances/:employeeId/:year')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: "Get an employee's annual leave of a year" })
  @ApiOkEnvelope(LeaveBalanceDto)
  getEmployeeBalance(
    @Param() params: LeaveBalanceParamsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<LeaveBalanceDto> {
    return this.entitlementQueries.getEmployeeBalance(params.employeeId, params.year, user);
  }

  @Patch('balances/:employeeId/:year')
  @Roles(ROLES.HR, ROLES.MANAGER)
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
