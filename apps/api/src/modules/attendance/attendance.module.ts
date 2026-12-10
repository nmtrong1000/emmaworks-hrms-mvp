import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { CorrectionRequestService } from './correction-request.service';
import { OvertimeRequestService } from './overtime-request.service';

@Module({
  imports: [AdministrationModule, EmployeesModule],
  controllers: [AttendanceController],
  providers: [AttendanceService, CorrectionRequestService, OvertimeRequestService],
})
export class AttendanceModule {}
