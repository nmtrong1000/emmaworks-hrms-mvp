import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EmployeeDocumentService } from './employee-document.service';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { ProfileChangeRequestService } from './profile-change-request.service';
import { ShiftAssignmentService } from './shift-assignment.service';

@Module({
  imports: [AdministrationModule],
  controllers: [EmployeesController],
  providers: [
    EmployeesService,
    EmployeeDocumentService,
    ProfileChangeRequestService,
    ShiftAssignmentService,
  ],
  exports: [
    EmployeesService,
    EmployeeDocumentService,
    ProfileChangeRequestService,
    ShiftAssignmentService,
  ],
})
export class EmployeesModule {}
