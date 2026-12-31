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
import { UserAccountDto } from '@api/modules/administration/dto/user-account.dto';
import {
  CreateEmployeeDto,
  EmployeeDto,
  EmployeeListItemDto,
  InviteEmployeeDto,
  ListEmployeesQueryDto,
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
  ListProfileChangeRequestsQueryDto,
  ProfileChangeRequestDto,
  RejectProfileChangeRequestDto,
} from './dto/profile-change-request.dto';
import {
  AssignShiftDto,
  ListShiftAssignmentsQueryDto,
  ShiftAssignmentDto,
} from './dto/shift-assignment.dto';
import { EmployeeDocumentService } from './employee-document.service';
import { EmployeesService } from './employees.service';
import { ProfileChangeRequestService } from './profile-change-request.service';
import { ShiftAssignmentService } from './shift-assignment.service';
import { EmployeesQueries } from './employees.queries';
import { EmployeeDocumentQueries } from './employee-document.queries';
import { ProfileChangeRequestQueries } from './profile-change-request.queries';
import { ShiftAssignmentQueries } from './shift-assignment.queries';

@ApiTags('employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(
    private readonly employees: EmployeesService,
    private readonly documents: EmployeeDocumentService,
    private readonly requests: ProfileChangeRequestService,
    private readonly shiftAssignments: ShiftAssignmentService,
    private readonly employeesQueries: EmployeesQueries,
    private readonly employeeDocumentQueries: EmployeeDocumentQueries,
    private readonly profileChangeRequestQueries: ProfileChangeRequestQueries,
    private readonly shiftAssignmentQueries: ShiftAssignmentQueries,
  ) {}

  // Before the :id routes, so the path is not read as an employee id.
  @Get('profile-change-requests')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List profile change requests, the pending ones first' })
  @ApiPagedEnvelope(ProfileChangeRequestDto)
  listAllRequests(
    @Query() query: ListProfileChangeRequestsQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<ProfileChangeRequestDto>> {
    return this.profileChangeRequestQueries.listAllRequests(query, user);
  }

  @Get('profile-change-requests/:id/documents/:documentId/download-url')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute link to a document of a pending request' })
  @ApiOkEnvelope(DownloadLinkDto)
  getRequestDocumentLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<DownloadLinkDto> {
    return this.profileChangeRequestQueries.createDownloadLink(id, documentId);
  }

  @Get('profile-change-requests/:id/contract-signed-copy/download-url')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute link to the signed copy of a pending request' })
  @ApiOkEnvelope(DownloadLinkDto)
  getRequestContractSignedCopyLink(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<DownloadLinkDto> {
    return this.profileChangeRequestQueries.createContractSignedCopyLink(id);
  }

  @Post('profile-change-requests/:id/approve')
  @Roles(ROLES.HR, ROLES.MANAGER)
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
  @Roles(ROLES.HR, ROLES.MANAGER)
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

  @Get()
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.ADMIN)
  @ApiOperation({ summary: 'List employees; Admin gets only names, work emails and accounts' })
  @ApiPagedEnvelope(EmployeeListItemDto)
  listEmployees(
    @Query() query: ListEmployeesQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<EmployeeListItemDto>> {
    return this.employeesQueries.listEmployees(query, user);
  }

  @Get(':id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get an employee profile' })
  @ApiOkEnvelope(EmployeeDto)
  getEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.getEmployee(id, user);
  }

  @Post()
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Create an employee profile' })
  @ApiCreatedEnvelope(EmployeeDto)
  createEmployee(
    @Body() body: CreateEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.createEmployee(body, user);
  }

  @Patch(':id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Edit an employee profile other than your own' })
  @ApiOkEnvelope(EmployeeDto)
  updateEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDto> {
    return this.employees.updateEmployee(id, body, user);
  }

  @Delete(':id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an employee profile that has no account' })
  @ApiNoContentResponse()
  deleteEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.employees.deleteEmployee(id, user);
  }

  @Post(':id/resign')
  @Roles(ROLES.HR, ROLES.MANAGER)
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

  @Post(':id/account')
  @Roles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER)
  @ApiOperation({
    summary: 'Invite the employee as Employee, HR or Manager; HR and Managers only as Employee',
  })
  @ApiCreatedEnvelope(EmployeeListItemDto)
  inviteEmployee(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: InviteEmployeeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeListItemDto> {
    return this.employees.inviteEmployee(id, body, user);
  }

  @Post(':id/account/resend-invitation')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send the invitation again with a new temporary password' })
  @ApiOkEnvelope(UserAccountDto)
  resendInvitation(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<UserAccountDto> {
    return this.employees.resendInvitation(id, user);
  }

  @Get(':id/shift-assignments')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: "List an employee's shifts, newest first" })
  @ApiPagedEnvelope(ShiftAssignmentDto)
  listShiftAssignments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListShiftAssignmentsQueryDto,
  ): Promise<Paged<ShiftAssignmentDto>> {
    return this.shiftAssignmentQueries.listAssignments(id, query);
  }

  @Post(':id/shift-assignments')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Give an employee a shift from today or a later date' })
  @ApiCreatedEnvelope(ShiftAssignmentDto)
  assignShift(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignShiftDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ShiftAssignmentDto> {
    return this.shiftAssignments.assign(id, body, user);
  }

  @Delete(':id/shift-assignments/:assignmentId')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a shift of an employee that has not started yet' })
  @ApiNoContentResponse()
  deleteShiftAssignment(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('assignmentId', ParseUUIDPipe) assignmentId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.shiftAssignments.deleteAssignment(id, assignmentId, user);
  }

  @Post(':id/document-uploads')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute form to upload a file to S3 (step 1 of 2)' })
  @ApiCreatedEnvelope(DocumentUploadDto)
  createUpload(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateDocumentUploadDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<DocumentUploadDto> {
    return this.documents.createUpload(id, body, user);
  }

  @Post(':id/documents')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Add an uploaded file to the profile (step 2 of 2)' })
  @ApiCreatedEnvelope(EmployeeDocumentDto)
  createDocument(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: CreateDocumentDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeDocumentDto> {
    return this.documents.createDocument(id, body, user);
  }

  @Get(':id/documents')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the documents on a profile' })
  @ApiPagedEnvelope(EmployeeDocumentDto)
  listDocuments(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListDocumentsQueryDto,
  ): Promise<Paged<EmployeeDocumentDto>> {
    return this.employeeDocumentQueries.listDocuments(id, query);
  }

  @Get(':id/documents/:documentId/download-url')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute link to download a document' })
  @ApiOkEnvelope(DownloadLinkDto)
  getDownloadLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<DownloadLinkDto> {
    return this.employeeDocumentQueries.createDownloadLink(id, documentId);
  }

  @Delete(':id/documents/:documentId')
  @Roles(ROLES.HR, ROLES.MANAGER)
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
