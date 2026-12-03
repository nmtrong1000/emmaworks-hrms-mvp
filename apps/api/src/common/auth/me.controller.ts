import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiOkEnvelope } from '@api/common/openapi/api-envelope.decorators';
import { type CurrentUser, LoggedInUser } from './current-user';
import { MeDto } from './me.dto';
import { Role } from './role';
import { Roles } from './roles.decorator';

/** The logged-in user. Phase 3 adds the linked employee record. */
@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  @Get()
  @Roles(Role.ADMIN, Role.HR, Role.EMPLOYEE)
  @ApiOperation({ summary: "Get the logged-in user's id and role" })
  @ApiOkEnvelope(MeDto)
  get(@LoggedInUser() user: CurrentUser): MeDto {
    return { id: user.id, role: user.role };
  }
}
