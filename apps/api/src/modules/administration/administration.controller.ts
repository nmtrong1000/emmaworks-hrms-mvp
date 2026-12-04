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
import { AdministrationService } from './administration.service';
import { AuditLogEntryDto, ListAuditLogQueryDto } from './dto/audit-log-entry.dto';
import {
  ChangeRoleDto,
  InviteAdminDto,
  ListUserAccountsQueryDto,
  UserAccountDto,
} from './dto/user-account.dto';

/** User accounts and the audit log, for Admin only (BRD 4.5). */
@ApiTags('administration')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller()
export class AdministrationController {
  constructor(private readonly administration: AdministrationService) {}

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

  @Get('audit-log')
  @ApiOperation({ summary: 'List audit log entries, newest first' })
  @ApiPagedEnvelope(AuditLogEntryDto)
  listAuditLog(@Query() query: ListAuditLogQueryDto): Promise<Paged<AuditLogEntryDto>> {
    return this.administration.listAuditLog(query);
  }
}
