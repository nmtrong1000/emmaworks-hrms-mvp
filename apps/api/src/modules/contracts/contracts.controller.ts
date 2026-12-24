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
import { AllowanceTypeQueries } from './allowance-type.queries';
import { AllowanceTypeService } from './allowance-type.service';
import { ContractQueries } from './contract.queries';
import { ContractService } from './contract.service';
import {
  AllowanceTypeDto,
  ListAllowanceTypesQueryDto,
  SaveAllowanceTypeDto,
} from './dto/allowance-type.dto';
import {
  AttachSignedCopyDto,
  ContractDto,
  ContractEmployeeDto,
  ContractListItemDto,
  CreateContractDto,
  CreateSignedCopyUploadDto,
  ListContractEmployeesQueryDto,
  ListContractsQueryDto,
  NextContractNumberDto,
  NextContractNumberQueryDto,
  SaveAppendixDto,
  SignedCopyDownloadLinkDto,
  SignedCopyUploadDto,
  UpdateContractDto,
} from './dto/contract.dto';

@ApiTags('contracts')
@ApiBearerAuth()
@Controller('contracts')
export class ContractsController {
  constructor(
    private readonly allowanceTypes: AllowanceTypeService,
    private readonly allowanceTypeQueries: AllowanceTypeQueries,
    private readonly contracts: ContractService,
    private readonly contractQueries: ContractQueries,
  ) {}

  @Get('allowance-types')
  @Roles(ROLES.ADMIN, ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List allowance types, the inactive ones included' })
  @ApiPagedEnvelope(AllowanceTypeDto)
  listAllowanceTypes(@Query() query: ListAllowanceTypesQueryDto): Promise<Paged<AllowanceTypeDto>> {
    return this.allowanceTypeQueries.list(query);
  }

  @Post('allowance-types')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Add an allowance type' })
  @ApiCreatedEnvelope(AllowanceTypeDto)
  createAllowanceType(
    @Body() body: SaveAllowanceTypeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AllowanceTypeDto> {
    return this.allowanceTypes.create(body.name, user);
  }

  @Patch('allowance-types/:id')
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Rename an allowance type' })
  @ApiOkEnvelope(AllowanceTypeDto)
  renameAllowanceType(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveAllowanceTypeDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AllowanceTypeDto> {
    return this.allowanceTypes.rename(id, body.name, user);
  }

  @Post('allowance-types/:id/deactivate')
  @HttpCode(HttpStatus.OK)
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Stop offering an allowance type on new contracts' })
  @ApiOkEnvelope(AllowanceTypeDto)
  deactivateAllowanceType(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AllowanceTypeDto> {
    return this.allowanceTypes.setActive(id, false, user);
  }

  @Post('allowance-types/:id/activate')
  @HttpCode(HttpStatus.OK)
  @Roles(ROLES.ADMIN)
  @ApiOperation({ summary: 'Offer an allowance type on new contracts again' })
  @ApiOkEnvelope(AllowanceTypeDto)
  activateAllowanceType(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<AllowanceTypeDto> {
    return this.allowanceTypes.setActive(id, true, user);
  }

  @Get('next-number')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Propose the number of the next contract of a year' })
  @ApiOkEnvelope(NextContractNumberDto)
  getNextNumber(@Query() query: NextContractNumberQueryDto): Promise<NextContractNumberDto> {
    return this.contractQueries.getNextNumber(query.year);
  }

  @Get('employees')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the employees you may add a contract for, yourself included' })
  @ApiPagedEnvelope(ContractEmployeeDto)
  listEmployees(
    @Query() query: ListContractEmployeesQueryDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<Paged<ContractEmployeeDto>> {
    return this.contractQueries.listEmployees(query, user);
  }

  @Post('signed-copy-uploads')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute form to upload a signed copy to S3 (step 1 of 2)' })
  @ApiCreatedEnvelope(SignedCopyUploadDto)
  createSignedCopyUpload(@Body() body: CreateSignedCopyUploadDto): Promise<SignedCopyUploadDto> {
    return this.contracts.createSignedCopyUpload(body);
  }

  @Get()
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'List the contracts of all employees or of one, newest first' })
  @ApiPagedEnvelope(ContractListItemDto)
  listContracts(@Query() query: ListContractsQueryDto): Promise<Paged<ContractListItemDto>> {
    return this.contractQueries.list(query);
  }

  @Get(':id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a contract with its appendices' })
  @ApiOkEnvelope(ContractDto)
  getContract(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contractQueries.getContract(id, user);
  }

  @Post()
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Add a contract; the current one ends on the day before it starts' })
  @ApiCreatedEnvelope(ContractDto)
  createContract(
    @Body() body: CreateContractDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contracts.createContract(body, user);
  }

  @Patch(':id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Edit a contract without a signed copy' })
  @ApiOkEnvelope(ContractDto)
  updateContract(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateContractDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contracts.updateContract(id, body, user);
  }

  @Delete(':id')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a contract without a signed copy and without appendices' })
  @ApiNoContentResponse()
  deleteContract(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.contracts.deletePaper({ contractId: id, appendixId: null }, user);
  }

  @Post(':id/attach-signed-copy')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add the uploaded signed copy of a contract, which locks it' })
  @ApiOkEnvelope(ContractDto)
  attachContractSignedCopy(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AttachSignedCopyDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contracts.attachSignedCopy({ contractId: id, appendixId: null }, body, user);
  }

  @Get(':id/signed-copy/download-url')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute link to the signed copy of a contract' })
  @ApiOkEnvelope(SignedCopyDownloadLinkDto)
  getContractSignedCopyLink(
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SignedCopyDownloadLinkDto> {
    return this.contractQueries.createDownloadLink({ contractId: id, appendixId: null });
  }

  @Delete(':id/signed-copy')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a wrong signed copy of a contract, which unlocks it' })
  @ApiNoContentResponse()
  deleteContractSignedCopy(
    @Param('id', ParseUUIDPipe) id: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.contracts.deleteSignedCopy({ contractId: id, appendixId: null }, user);
  }

  @Post(':id/appendices')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Add an appendix with the complete terms from a day on' })
  @ApiCreatedEnvelope(ContractDto)
  createAppendix(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveAppendixDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contracts.createAppendix(id, body, user);
  }

  @Patch(':id/appendices/:appendixId')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Edit an appendix without a signed copy' })
  @ApiOkEnvelope(ContractDto)
  updateAppendix(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appendixId', ParseUUIDPipe) appendixId: string,
    @Body() body: SaveAppendixDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contracts.updateAppendix(id, appendixId, body, user);
  }

  @Delete(':id/appendices/:appendixId')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an appendix without a signed copy' })
  @ApiNoContentResponse()
  deleteAppendix(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appendixId', ParseUUIDPipe) appendixId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.contracts.deletePaper({ contractId: id, appendixId }, user);
  }

  @Post(':id/appendices/:appendixId/attach-signed-copy')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Add the uploaded signed copy of an appendix, which locks it' })
  @ApiOkEnvelope(ContractDto)
  attachAppendixSignedCopy(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appendixId', ParseUUIDPipe) appendixId: string,
    @Body() body: AttachSignedCopyDto,
    @LoggedInUser() user: CurrentUser,
  ): Promise<ContractDto> {
    return this.contracts.attachSignedCopy({ contractId: id, appendixId }, body, user);
  }

  @Get(':id/appendices/:appendixId/signed-copy/download-url')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @ApiOperation({ summary: 'Get a 5-minute link to the signed copy of an appendix' })
  @ApiOkEnvelope(SignedCopyDownloadLinkDto)
  getAppendixSignedCopyLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appendixId', ParseUUIDPipe) appendixId: string,
  ): Promise<SignedCopyDownloadLinkDto> {
    return this.contractQueries.createDownloadLink({ contractId: id, appendixId });
  }

  @Delete(':id/appendices/:appendixId/signed-copy')
  @Roles(ROLES.HR, ROLES.MANAGER)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a wrong signed copy of an appendix, which unlocks it' })
  @ApiNoContentResponse()
  deleteAppendixSignedCopy(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appendixId', ParseUUIDPipe) appendixId: string,
    @LoggedInUser() user: CurrentUser,
  ): Promise<void> {
    return this.contracts.deleteSignedCopy({ contractId: id, appendixId }, user);
  }
}
