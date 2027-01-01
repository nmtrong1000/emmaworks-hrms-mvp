import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { PayrollModule } from '@api/modules/payroll/payroll.module';
import { ContractsModule } from '@api/modules/contracts/contracts.module';
import { EmployeeDocumentQueries } from './employee-document.queries';
import { EmployeeDocumentService } from './employee-document.service';
import { EmployeesController } from './employees.controller';
import { EmployeesQueries } from './employees.queries';
import { EmployeesService } from './employees.service';
import { ProfileChangeRequestQueries } from './profile-change-request.queries';
import { ProfileChangeRequestService } from './profile-change-request.service';
import { ShiftAssignmentQueries } from './shift-assignment.queries';
import { ShiftAssignmentService } from './shift-assignment.service';

@Module({
  imports: [AdministrationModule, ContractsModule, PayrollModule],
  controllers: [EmployeesController],
  providers: [
    EmployeesService,
    EmployeesQueries,
    EmployeeDocumentService,
    EmployeeDocumentQueries,
    ProfileChangeRequestService,
    ProfileChangeRequestQueries,
    ShiftAssignmentService,
    ShiftAssignmentQueries,
  ],
  exports: [
    EmployeesService,
    EmployeesQueries,
    EmployeeDocumentService,
    EmployeeDocumentQueries,
    ProfileChangeRequestService,
    ProfileChangeRequestQueries,
  ],
})
export class EmployeesModule {}
