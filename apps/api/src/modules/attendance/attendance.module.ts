import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { LeaveModule } from '@api/modules/leave/leave.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceService } from './attendance.service';
import { CorrectionRequestService } from './correction-request.service';
import { OvertimeRequestService } from './overtime-request.service';
import { TimesheetService } from './timesheet.service';

@Module({
  imports: [AdministrationModule, EmployeesModule, LeaveModule],
  controllers: [AttendanceController],
  providers: [
    AttendanceService,
    CorrectionRequestService,
    OvertimeRequestService,
    TimesheetService,
  ],
  exports: [AttendanceService, CorrectionRequestService, OvertimeRequestService, TimesheetService],
})
export class AttendanceModule {}
