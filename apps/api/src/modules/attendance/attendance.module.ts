import { Module } from '@nestjs/common';
import { AttendanceController } from './attendance.controller';
import { AttendanceQueries } from './attendance.queries';
import { AttendanceService } from './attendance.service';
import { CorrectionRequestQueries } from './correction-request.queries';
import { CorrectionRequestService } from './correction-request.service';
import { OvertimeRequestQueries } from './overtime-request.queries';
import { OvertimeRequestService } from './overtime-request.service';
import { TimesheetQueries } from './timesheet.queries';
import { WorkScheduleQueries } from './work-schedule.queries';

@Module({
  controllers: [AttendanceController],
  providers: [
    AttendanceService,
    AttendanceQueries,
    CorrectionRequestService,
    CorrectionRequestQueries,
    OvertimeRequestService,
    OvertimeRequestQueries,
    TimesheetQueries,
    WorkScheduleQueries,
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
