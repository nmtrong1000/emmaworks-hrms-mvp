import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@api/common/auth/role';
import { Roles } from '@api/common/auth/roles.decorator';
import { ApiOkEnvelope } from '@api/common/openapi/api-envelope.decorators';
import { ExportMonthParamDto, TimesheetExportDto } from './dto/timesheet-export.dto';
import { ReportsService } from './reports.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post('timesheet-months/:month/export')
  @Roles(Role.HR)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Build the Excel file of a month and get a link to download it' })
  @ApiOkEnvelope(TimesheetExportDto)
  exportTimesheets(@Param() params: ExportMonthParamDto): Promise<TimesheetExportDto> {
    return this.reports.exportTimesheets(params.month);
  }
}
