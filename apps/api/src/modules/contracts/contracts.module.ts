import { Module } from '@nestjs/common';
import { AllowanceTypeQueries } from './allowance-type.queries';
import { AllowanceTypeService } from './allowance-type.service';
import { ContractFileQueries } from './contract-file.queries';
import { ContractFileService } from './contract-file.service';
import { ContractTemplateQueries } from './contract-template.queries';
import { ContractTemplateService } from './contract-template.service';
import { ContractQueries } from './contract.queries';
import { ContractService } from './contract.service';
import { ContractsController } from './contracts.controller';

@Module({
  controllers: [ContractsController],
  providers: [
    AllowanceTypeService,
    AllowanceTypeQueries,
    ContractService,
    ContractQueries,
    ContractTemplateService,
    ContractTemplateQueries,
    ContractFileService,
    ContractFileQueries,
  ],
  exports: [ContractService, ContractQueries],
})
export class ContractsModule {}
