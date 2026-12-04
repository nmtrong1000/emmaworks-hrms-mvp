import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { DepartmentService } from './department.service';
import { EmployeesController } from './employees.controller';
import { EmployeesService } from './employees.service';
import { PositionService } from './position.service';

@Module({
  imports: [AdministrationModule],
  controllers: [EmployeesController],
  providers: [EmployeesService, DepartmentService, PositionService],
  exports: [EmployeesService],
})
export class EmployeesModule {}
