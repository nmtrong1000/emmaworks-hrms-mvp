import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type CurrentUser, LoggedInUser } from '@api/common/auth/current-user';
import { Role } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import { DateRangeListQueryDto, type Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import { AdministrationService } from './administration.service';
import { AuditLogEntryDto, ListAuditLogQueryDto } from './dto/audit-log-entry.dto';
import {
  ChangeRoleDto,
  InviteAdminDto,
  ListUserAccountsQueryDto,
  UserAccountDto,
} from './dto/user-account.dto';
import {
  CalendarMonthDto,
  CalendarMonthParamDto,
  SaveWorkingCalendarEntryDto,
  WorkingCalendarEntryDto,
} from './dto/working-calendar-entry.dto';
import { WorkingCalendarService } from './working-calendar.service';

/** User accounts, the working calendar and the audit log, for Admin; HR and staff read the calendar. */
@ApiTags('administration')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller()
export class AdministrationController {
  constructor(
    private readonly administration: AdministrationService,
    private readonly calendar: WorkingCalendarService,
  ) {}

  @Get('user-accounts')
  @ApiOperation({ summary: 'List user accounts' })
  @ApiPagedEnvelope(UserAccountDto)
  listAccounts(@Query() query: ListUserAccountsQueryDto): Promise<Paged<UserAccountDto>> {
    return this.administration.list(query);
  }

  @Post('user-accounts')
  @ApiOperation({ summary: 'Invite an Admin by email' })
  @ApiCreatedEnvelope(UserAccountDto)
  inviteAdmin(
    @Body() body: InviteAdminDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.administration.invite(
      { email: body.email, role: Role.ADMIN, language: body.language, employeeId: null },
      user,
    );
  }

  @Patch('user-accounts/:id')
  @ApiOperation({ summary: 'Change the role of a user between HR and Employee' })
  @ApiOkEnvelope(UserAccountDto)
  changeRole(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeRoleDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.administration.changeRole(id, body.role, user);
  }

  @Post('user-accounts/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deactivate a user account' })
  @ApiOkEnvelope(UserAccountDto)
  deactivate(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.administration.deactivate(id, user);
  }

  @Post('user-accounts/:id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate a deactivated user account again' })
  @ApiOkEnvelope(UserAccountDto)
  activate(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.administration.activate(id, user);
  }

  @Post('user-accounts/:id/resend-invitation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the invitation again with a new temporary password' })
  @ApiOkEnvelope(UserAccountDto)
  resendInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.administration.resendInvitation(id, user);
  }

  @Get('working-calendar-entries')
  @Roles(Role.ADMIN, Role.HR)
  @ApiOperation({ summary: 'List public holidays and make-up working days in a date range' })
  @ApiPagedEnvelope(WorkingCalendarEntryDto)
  listCalendarEntries(
    @Query() query: DateRangeListQueryDto,
  ): Promise<Paged<WorkingCalendarEntryDto>> {
    return this.calendar.list(query);
  }

  @Post('working-calendar-entries')
  @ApiOperation({ summary: 'Add a public holiday or a make-up working day' })
  @ApiCreatedEnvelope(WorkingCalendarEntryDto)
  createCalendarEntry(
    @Body() body: SaveWorkingCalendarEntryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<WorkingCalendarEntryDto> {
    return this.calendar.create(body, user);
  }

  @Patch('working-calendar-entries/:id')
  @ApiOperation({ summary: 'Change a public holiday or a make-up working day' })
  @ApiOkEnvelope(WorkingCalendarEntryDto)
  updateCalendarEntry(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveWorkingCalendarEntryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<WorkingCalendarEntryDto> {
    return this.calendar.update(id, body, user);
  }

  @Delete('working-calendar-entries/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a public holiday or a make-up working day' })
  @ApiNoContentResponse()
  deleteCalendarEntry(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.calendar.delete(id, user);
  }

  @Get('calendar-months/:month')
  @Roles(Role.ADMIN, Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get each day of a month: working day or not' })
  @ApiOkEnvelope(CalendarMonthDto)
  getCalendarMonth(@Param() params: CalendarMonthParamDto): Promise<CalendarMonthDto> {
    return this.calendar.getMonth(params.month);
  }

  @Get('audit-log')
  @ApiOperation({ summary: 'List audit log entries, newest first' })
  @ApiPagedEnvelope(AuditLogEntryDto)
  listAuditLog(@Query() query: ListAuditLogQueryDto): Promise<Paged<AuditLogEntryDto>> {
    return this.administration.listAuditLog(query);
  }
}
