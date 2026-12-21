import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { LeaveModule } from '@api/modules/leave/leave.module';
import { AttendanceController } from './attendance.controller';
import { AttendanceQueries } from './attendance.queries';
import { AttendanceService } from './attendance.service';
import { CorrectionRequestQueries } from './correction-request.queries';
import { CorrectionRequestService } from './correction-request.service';
import { OvertimeRequestQueries } from './overtime-request.queries';
import { OvertimeRequestService } from './overtime-request.service';
import { TimesheetQueries } from './timesheet.queries';

@Module({
  imports: [AdministrationModule, EmployeesModule, LeaveModule],
  controllers: [AttendanceController],
  providers: [
    AttendanceService,
    AttendanceQueries,
    CorrectionRequestService,
    CorrectionRequestQueries,
    OvertimeRequestService,
    OvertimeRequestQueries,
    TimesheetQueries,
  ],
  exports: [
    AttendanceService,
    AttendanceQueries,
    CorrectionRequestService,
    CorrectionRequestQueries,
    OvertimeRequestService,
    OvertimeRequestQueries,
    TimesheetQueries,
  ],
})
export class AttendanceModule {}
