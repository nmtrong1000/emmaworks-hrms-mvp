import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';

@Module({
  imports: [AdministrationModule, EmployeesModule],
  controllers: [AttendanceController],
  providers: [AttendanceService],
})
export class AttendanceModule {}
