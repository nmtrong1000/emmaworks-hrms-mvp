import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { DepartmentService } from './department.service';
import { EmployeeDocumentService } from './employee-document.service';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { PositionService } from './position.service';
import { ProfileChangeRequestService } from './profile-change-request.service';
import { ShiftService } from './shift.service';

@Module({
  imports: [AdministrationModule],
  controllers: [EmployeesController],
  providers: [
    EmployeesService,
    DepartmentService,
    PositionService,
    EmployeeDocumentService,
    ProfileChangeRequestService,
    ShiftService,
  ],
  exports: [EmployeesService, ShiftService],
})
export class EmployeesModule {}
