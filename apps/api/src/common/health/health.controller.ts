import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '@api/common/auth/roles.decorator';
import { ApiOkEnvelope } from '@api/common/openapi/api-envelope.decorators';
import { HealthDto } from './health.dto';
import { HealthService } from './health.service';

/** The only route reachable without a token (NFR-08). */
@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Report whether the API and the database are reachable' })
  @ApiOkEnvelope(HealthDto)
  check(): Promise<HealthDto> {
    return this.healthService.check();
  }
}
