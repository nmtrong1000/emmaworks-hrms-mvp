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
import { ROLES } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import type { Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import { AdministrationService } from './administration.service';
import { CompanyDetailsQueries } from './company-details.queries';
import { CompanyDetailsService } from './company-details.service';
import { DepartmentService } from './department.service';
import { CompanyDetailsDto, SaveCompanyDetailsDto } from './dto/company-details.dto';
import { DepartmentDto, SaveDepartmentDto } from './dto/department.dto';
import { ListUnitsQueryDto } from './dto/list-units.dto';
import { PositionDto, SavePositionDto } from './dto/position.dto';
import { ListShiftsQueryDto, SaveShiftDto, ShiftDto } from './dto/shift.dto';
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
  ListWorkingCalendarEntriesQueryDto,
  SaveWorkingCalendarEntryDto,
  WorkingCalendarEntryDto,
} from './dto/working-calendar-entry.dto';
import { PositionService } from './position.service';
import { ShiftService } from './shift.service';
import { WorkingCalendarService } from './working-calendar.service';
import { AdministrationQueries } from './administration.queries';
import { ShiftQueries } from './shift.queries';
import { DepartmentQueries } from './department.queries';
import { PositionQueries } from './position.queries';
import { WorkingCalendarQueries } from './working-calendar.queries';

@ApiTags('administration')
@ApiBearerAuth()
@Roles(ROLES.ADMIN)
@Controller('administration')
export class AdministrationController {
  constructor(
    private readonly administration: AdministrationService,
    private readonly calendar: WorkingCalendarService,
    private readonly companyDetails: CompanyDetailsService,
    private readonly departments: DepartmentService,
    private readonly positions: PositionService,
    private readonly shifts: ShiftService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly shiftQueries: ShiftQueries,
    private readonly companyDetailsQueries: CompanyDetailsQueries,
    private readonly departmentQueries: DepartmentQueries,
    private readonly positionQueries: PositionQueries,
    private readonly workingCalendarQueries: WorkingCalendarQueries,
  ) {}

  @Get('company-details')
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.ADMIN)
  @ApiOperation({ summary: 'Get the company details' })
  @ApiOkEnvelope(CompanyDetailsDto)
  getCompanyDetails(): Promise<CompanyDetailsDto> {
    return this.companyDetailsQueries.get();
  }

  @Patch('company-details')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Save the company details' })
  @ApiOkEnvelope(CompanyDetailsDto)
  saveCompanyDetails(
    @Body() body: SaveCompanyDetailsDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CompanyDetailsDto> {
    return this.companyDetails.save(body, user);
  }

  @Get('departments')
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.ADMIN)
  @ApiOperation({ summary: 'List departments' })
  @ApiPagedEnvelope(DepartmentDto)
  listDepartments(@Query() query: ListUnitsQueryDto): Promise<Paged<DepartmentDto>> {
    return this.departmentQueries.list(query);
  }

  @Post('departments')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Add a department' })
  @ApiCreatedEnvelope(DepartmentDto)
  createDepartment(
    @Body() body: SaveDepartmentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DepartmentDto> {
    return this.departments.create(body.name, user);
  }

  @Patch('departments/:id')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Rename a department' })
  @ApiOkEnvelope(DepartmentDto)
  renameDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveDepartmentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DepartmentDto> {
    return this.departments.rename(id, body.name, user);
  }

  @Delete('departments/:id')
  @Roles(ROLES.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a department that no employee belongs to' })
  @ApiNoContentResponse()
  deleteDepartment(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.departments.delete(id, user);
  }

  @Get('positions')
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.ADMIN)
  @ApiOperation({ summary: 'List positions' })
  @ApiPagedEnvelope(PositionDto)
  listPositions(@Query() query: ListUnitsQueryDto): Promise<Paged<PositionDto>> {
    return this.positionQueries.list(query);
  }

  @Post('positions')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Add a position' })
  @ApiCreatedEnvelope(PositionDto)
  createPosition(
    @Body() body: SavePositionDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<PositionDto> {
    return this.positions.create(body.name, user);
  }

  @Patch('positions/:id')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Rename a position' })
  @ApiOkEnvelope(PositionDto)
  renamePosition(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SavePositionDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<PositionDto> {
    return this.positions.rename(id, body.name, user);
  }

  @Delete('positions/:id')
  @Roles(ROLES.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a position that no employee holds' })
  @ApiNoContentResponse()
  deletePosition(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.positions.delete(id, user);
  }

  @Get('shifts')
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.ADMIN)
  @ApiOperation({ summary: 'List shifts' })
  @ApiPagedEnvelope(ShiftDto)
  listShifts(@Query() query: ListShiftsQueryDto): Promise<Paged<ShiftDto>> {
    return this.shiftQueries.list(query);
  }

  @Post('shifts')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Add a shift; employees without a shift get it from their start date' })
  @ApiCreatedEnvelope(ShiftDto)
  createShift(@Body() body: SaveShiftDto, @LoggedInUser() user: CurrentUser): Promise<ShiftDto> {
    return this.shifts.create(body, user);
  }

  @Patch('shifts/:id')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Change a shift; past days keep the times they had' })
  @ApiOkEnvelope(ShiftDto)
  updateShift(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveShiftDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ShiftDto> {
    return this.shifts.update(id, body, user);
  }

  @Delete('shifts/:id')
  @Roles(ROLES.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a shift that no employee has or had' })
  @ApiNoContentResponse()
  deleteShift(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.shifts.delete(id, user);
  }

  @Get('user-accounts')
  @ApiOperation({ summary: 'List user accounts' })
  @ApiPagedEnvelope(UserAccountDto)
  listAccounts(@Query() query: ListUserAccountsQueryDto): Promise<Paged<UserAccountDto>> {
    return this.administrationQueries.list(query);
  }

  @Post('user-accounts')
  @ApiOperation({ summary: 'Invite an Admin by email' })
  @ApiCreatedEnvelope(UserAccountDto)
  inviteAdmin(
    @Body() body: InviteAdminDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.administration.invite(
      { email: body.email, role: ROLES.ADMIN, language: body.language, employeeId: null },
      user,
    );
  }

  @Patch('user-accounts/:id')
  @ApiOperation({ summary: 'Change the role of a user to Employee, HR or Manager' })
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
  @Roles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List public holidays and make-up working days in a date range' })
  @ApiPagedEnvelope(WorkingCalendarEntryDto)
  listCalendarEntries(
    @Query() query: ListWorkingCalendarEntriesQueryDto,
  ): Promise<Paged<WorkingCalendarEntryDto>> {
    return this.workingCalendarQueries.list(query);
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
  @Roles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE)
  @ApiOperation({ summary: 'Get each day of a month: working day or not' })
  @ApiOkEnvelope(CalendarMonthDto)
  getCalendarMonth(@Param() params: CalendarMonthParamDto): Promise<CalendarMonthDto> {
    return this.workingCalendarQueries.getMonth(params.month);
  }

  @Get('audit-log')
  @ApiOperation({ summary: 'List audit log entries, newest first' })
  @ApiPagedEnvelope(AuditLogEntryDto)
  listAuditLog(@Query() query: ListAuditLogQueryDto): Promise<Paged<AuditLogEntryDto>> {
    return this.administrationQueries.listAuditLog(query);
  }
}
