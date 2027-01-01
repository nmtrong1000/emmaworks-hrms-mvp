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
import { CutOffDayQueries } from './cut-off-day.queries';
import { CutOffDayService } from './cut-off-day.service';
import {
  CutOffDayDto,
  CutOffPreviewDto,
  ListCutOffDaysQueryDto,
  PayPeriodDto,
  SaveCutOffDayDto,
} from './dto/cut-off-day.dto';
import { ListRateSetsQueryDto, RateSetDto, SaveRateSetDto } from './dto/rate-set.dto';
import { EmployeeTaxInsuranceDto, SaveTaxInsuranceDto } from './dto/tax-insurance.dto';
import { RateSetQueries } from './rate-set.queries';
import { RateSetService } from './rate-set.service';
import { TaxInsuranceQueries } from './tax-insurance.queries';
import { TaxInsuranceService } from './tax-insurance.service';

@ApiTags('payroll')
@ApiBearerAuth()
@Controller('payroll')
export class PayrollController {
  constructor(
    private readonly cutOffDays: CutOffDayService,
    private readonly cutOffDayQueries: CutOffDayQueries,
    private readonly rateSets: RateSetService,
    private readonly rateSetQueries: RateSetQueries,
    private readonly taxInsurance: TaxInsuranceService,
    private readonly taxInsuranceQueries: TaxInsuranceQueries,
  ) {}

  @Get('pay-periods/current')
  @Roles(ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE)
  @ApiOperation({ summary: 'Get the pay period of today' })
  @ApiOkEnvelope(PayPeriodDto)
  getCurrentPeriod(): Promise<PayPeriodDto> {
    return this.cutOffDayQueries.getCurrentPeriod();
  }

  @Get('cut-off-days')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the cut-off days with the first period of each, newest first' })
  @ApiPagedEnvelope(CutOffDayDto)
  listCutOffDays(@Query() query: ListCutOffDaysQueryDto): Promise<Paged<CutOffDayDto>> {
    return this.cutOffDayQueries.list(query);
  }

  @Post('cut-off-days/preview')
  @HttpCode(HttpStatus.OK)
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get the first two periods of a cut-off day before saving it' })
  @ApiOkEnvelope(CutOffPreviewDto)
  previewCutOffDay(@Body() body: SaveCutOffDayDto): Promise<CutOffPreviewDto> {
    return this.cutOffDayQueries.preview(body);
  }

  @Post('cut-off-days')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Set the cut-off day from a period on, in place of later changes' })
  @ApiCreatedEnvelope(CutOffDayDto)
  saveCutOffDay(
    @Body() body: SaveCutOffDayDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<CutOffDayDto> {
    return this.cutOffDays.save(body, user);
  }

  @Get('rate-sets')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the sets of legal rates and limits, newest first' })
  @ApiPagedEnvelope(RateSetDto)
  listRateSets(@Query() query: ListRateSetsQueryDto): Promise<Paged<RateSetDto>> {
    return this.rateSetQueries.list(query);
  }

  @Post('rate-sets')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Add a set of rates and limits from a day on' })
  @ApiCreatedEnvelope(RateSetDto)
  createRateSet(
    @Body() body: SaveRateSetDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<RateSetDto> {
    return this.rateSets.create(body, user);
  }

  @Patch('rate-sets/:id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Change a set of rates and limits' })
  @ApiOkEnvelope(RateSetDto)
  updateRateSet(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveRateSetDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<RateSetDto> {
    return this.rateSets.update(id, body, user);
  }

  @Delete('rate-sets/:id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a set of rates and limits, except the earliest' })
  @ApiNoContentResponse()
  deleteRateSet(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.rateSets.delete(id, user);
  }

  @Get('tax-insurance/:employeeId')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get the dependants and insurance salary of an employee' })
  @ApiOkEnvelope(EmployeeTaxInsuranceDto)
  getTaxInsurance(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeTaxInsuranceDto> {
    return this.taxInsuranceQueries.getOfEmployee(employeeId, user);
  }

  @Patch('tax-insurance/:employeeId')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Set the dependants and insurance salary of an employee from a period' })
  @ApiOkEnvelope(EmployeeTaxInsuranceDto)
  saveTaxInsurance(
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() body: SaveTaxInsuranceDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<EmployeeTaxInsuranceDto> {
    return this.taxInsurance.save(employeeId, body, user);
  }
}
