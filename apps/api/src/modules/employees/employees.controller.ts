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
import type { Paged } from '@api/common/http/paged';
import {
  ApiCreatedEnvelope,
  ApiOkEnvelope,
  ApiPagedEnvelope,
} from '@api/common/openapi/api-envelope.decorators';
import {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  InviteEmployeeDto,
  ListEmployeesQueryDto,
  OwnProfileDto,
  ResignEmployeeDto,
  UpdateEmployeeDto,
} from './dto/employee.dto';
import {
  CreateDocumentDto,
  CreateDocumentUploadDto,
  DocumentUploadDto,
  DownloadLinkDto,
  EmployeeDocumentDto,
  ListDocumentsQueryDto,
} from './dto/employee-document.dto';
import {
  CreateProfileChangeRequestDto,
  ListProfileChangeRequestsQueryDto,
  ProfileChangeRequestDto,
  RejectProfileChangeRequestDto,
} from './dto/profile-change-request.dto';
import { DepartmentDto, SaveDepartmentDto } from './dto/department.dto';
import { PositionDto, SavePositionDto } from './dto/position.dto';
import { ListUnitsQueryDto } from './dto/list-units.dto';
import {
  AssignShiftDto,
  ListShiftAssignmentsQueryDto,
  ListShiftsQueryDto,
  SaveShiftDto,
  ShiftAssignmentDto,
  ShiftDto,
} from './dto/shift.dto';
import { DepartmentService } from './department.service';
import { EmployeeDocumentService } from './employee-document.service';
import { EmployeesService } from './employees.service';
import { PositionService } from './position.service';
import { ProfileChangeRequestService } from './profile-change-request.service';
import { ShiftService } from './shift.service';

@ApiTags('employees')
@ApiBearerAuth()
@Controller()
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly departments: DepartmentService,
    private readonly positions: PositionService,
    private readonly documents: EmployeeDocumentService,
    private readonly requests: ProfileChangeRequestService,
    private readonly shifts: ShiftService,
  ) {}

  @Get('departments')
  @Roles(Role.HR, Role.ADMIN)
  @ApiOperation({ summary: 'List departments' })
  @ApiPagedEnvelope(DepartmentDto)
  listDepartments(@Query() query: ListUnitsQueryDto): Promise<Paged<DepartmentDto>> {
    return this.departments.list(query);
  }

  @Post('departments')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Add a department' })
  @ApiCreatedEnvelope(DepartmentDto)
  createDepartment(
    @Body() body: SaveDepartmentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DepartmentDto> {
    return this.departments.create(body.name, user);
  }

  @Patch('departments/:id')
  @Roles(Role.ADMIN)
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
  @Roles(Role.ADMIN)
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
  @Roles(Role.HR, Role.ADMIN)
  @ApiOperation({ summary: 'List positions' })
  @ApiPagedEnvelope(PositionDto)
  listPositions(@Query() query: ListUnitsQueryDto): Promise<Paged<PositionDto>> {
    return this.positions.list(query);
  }

  @Post('positions')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Add a position' })
  @ApiCreatedEnvelope(PositionDto)
  createPosition(
    @Body() body: SavePositionDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<PositionDto> {
    return this.positions.create(body.name, user);
  }

  @Patch('positions/:id')
  @Roles(Role.ADMIN)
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
  @Roles(Role.ADMIN)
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
  @Roles(Role.HR, Role.ADMIN)
  @ApiOperation({ summary: 'List shifts' })
  @ApiPagedEnvelope(ShiftDto)
  listShifts(@Query() query: ListShiftsQueryDto): Promise<Paged<ShiftDto>> {
    return this.shifts.list(query);
  }

  @Post('shifts')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Add a shift; employees without a shift get it from their start date' })
  @ApiCreatedEnvelope(ShiftDto)
  createShift(@Body() body: SaveShiftDto, @LoggedInUser() user: CurrentUser): Promise<ShiftDto> {
    return this.shifts.create(body, user);
  }

  @Patch('shifts/:id')
  @Roles(Role.ADMIN)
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
  @Roles(Role.ADMIN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a shift that no employee has or had' })
  @ApiNoContentResponse()
  deleteShift(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.shifts.delete(id, user);
  }

  @Get('employees')
  @Roles(Role.HR, Role.ADMIN)
  @ApiOperation({ summary: 'List employees; Admin gets only names, work emails and accounts' })
  @ApiPagedEnvelope(EmployeeListItemDto)
  listEmployees(
    @Query() query: ListEmployeesQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<EmployeeListItemDto>> {
    return this.employees.listEmployees(query, user);
  }

  @Get('employees/:id')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get an employee profile' })
  @ApiOkEnvelope(EmployeeDto)
  getEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.getEmployee(id, user);
  }

  @Post('employees')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Create an employee profile' })
  @ApiCreatedEnvelope(EmployeeDto)
  createEmployee(
    @Body() body: CreateEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.createEmployee(body, user);
  }

  @Patch('employees/:id')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Edit an employee profile other than your own' })
  @ApiOkEnvelope(EmployeeDto)
  updateEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.updateEmployee(id, body, user);
  }

  @Delete('employees/:id')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an employee profile that has no account' })
  @ApiNoContentResponse()
  deleteEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.employees.deleteEmployee(id, user);
  }

  @Post('employees/:id/resign')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set the employee to resigned and deactivate the account' })
  @ApiOkEnvelope(EmployeeDto)
  resignEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResignEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.resignEmployee(id, body.lastWorkingDay, user);
  }

  @Post('employees/:id/account')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Invite the employee with an HR or Employee account' })
  @ApiCreatedEnvelope(EmployeeListItemDto)
  inviteEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: InviteEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeListItemDto> {
    return this.employees.inviteEmployee(id, body, user);
  }

  @Get('employees/:id/shift-assignments')
  @Roles(Role.HR)
  @ApiOperation({ summary: "List an employee's shifts, newest first" })
  @ApiPagedEnvelope(ShiftAssignmentDto)
  listShiftAssignments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListShiftAssignmentsQueryDto,
  ): Promise<Paged<ShiftAssignmentDto>> {
    return this.shifts.listAssignments(id, query);
  }

  @Post('employees/:id/shift-assignments')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Give an employee a shift from today or a later date' })
  @ApiCreatedEnvelope(ShiftAssignmentDto)
  assignShift(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignShiftDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ShiftAssignmentDto> {
    return this.shifts.assign(id, body, user);
  }

  @Delete('employees/:id/shift-assignments/:assignmentId')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a shift of an employee that has not started yet' })
  @ApiNoContentResponse()
  deleteShiftAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.shifts.deleteAssignment(id, assignmentId, user);
  }

  @Get('me/profile')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get your own employee profile' })
  @ApiOkEnvelope(OwnProfileDto)
  getOwnProfile(@LoggedInUser() user: CurrentUser): Promise<OwnProfileDto> {
    return this.employees.getOwnProfile(user);
  }

  @Get('me/documents')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List the documents on your own profile' })
  @ApiPagedEnvelope(EmployeeDocumentDto)
  listOwnDocuments(
    @Query() query: ListDocumentsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<EmployeeDocumentDto>> {
    return this.documents.listOwnDocuments(user, query);
  }

  @Get('me/documents/:documentId/download-url')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Get a 5-minute link to download one of your documents' })
  @ApiOkEnvelope(DownloadLinkDto)
  getOwnDownloadLink(
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DownloadLinkDto> {
    return this.documents.createOwnDownloadLink(user, documentId);
  }

  @Get('me/profile-change-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List your own profile change requests' })
  @ApiPagedEnvelope(ProfileChangeRequestDto)
  listOwnRequests(
    @Query() query: ListProfileChangeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    return this.requests.listOwnRequests(query, user);
  }

  @Post('me/profile-change-requests')
  @Roles(Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Ask HR to change some of your personal details' })
  @ApiCreatedEnvelope(ProfileChangeRequestDto)
  submitRequest(
    @Body() body: CreateProfileChangeRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    return this.requests.submitRequest(body, user);
  }

  @Post('me/profile-change-requests/:id/cancel')
  @Roles(Role.HR, Role.EMPLOYEE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel your pending profile change request' })
  @ApiOkEnvelope(ProfileChangeRequestDto)
  cancelRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    return this.requests.cancelRequest(id, user);
  }

  @Get('profile-change-requests')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List profile change requests, the pending ones first' })
  @ApiPagedEnvelope(ProfileChangeRequestDto)
  listAllRequests(
    @Query() query: ListProfileChangeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    return this.requests.listAllRequests(query, user);
  }

  @Post('profile-change-requests/:id/approve')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Approve a request: the new values go on the profile at once' })
  @ApiOkEnvelope(ProfileChangeRequestDto)
  approveRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    return this.requests.approveRequest(id, user);
  }

  @Post('profile-change-requests/:id/reject')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reject a request with a reason' })
  @ApiOkEnvelope(ProfileChangeRequestDto)
  rejectRequest(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: RejectProfileChangeRequestDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ProfileChangeRequestDto> {
    return this.requests.rejectRequest(id, body, user);
  }

  @Post('employees/:id/document-uploads')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get a 5-minute form to upload a file to S3 (step 1 of 2)' })
  @ApiCreatedEnvelope(DocumentUploadDto)
  createUpload(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateDocumentUploadDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DocumentUploadDto> {
    return this.documents.createUpload(id, body, user);
  }

  @Post('employees/:id/documents')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Add an uploaded file to the profile (step 2 of 2)' })
  @ApiCreatedEnvelope(EmployeeDocumentDto)
  createDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateDocumentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDocumentDto> {
    return this.documents.createDocument(id, body, user);
  }

  @Get('employees/:id/documents')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'List the documents on a profile' })
  @ApiPagedEnvelope(EmployeeDocumentDto)
  listDocuments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListDocumentsQueryDto,
  ): Promise<Paged<EmployeeDocumentDto>> {
    return this.documents.listDocuments(id, query);
  }

  @Get('employees/:id/documents/:documentId/download-url')
  @Roles(Role.HR)
  @ApiOperation({ summary: 'Get a 5-minute link to download a document' })
  @ApiOkEnvelope(DownloadLinkDto)
  getDownloadLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<DownloadLinkDto> {
    return this.documents.createDownloadLink(id, documentId);
  }

  @Delete('employees/:id/documents/:documentId')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a document and its file' })
  @ApiNoContentResponse()
  deleteDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.documents.deleteDocument(id, documentId, user);
  }
}
