import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { EntitlementService } from './entitlement.service';
import { LeaveCalendarService } from './leave-calendar.service';
import { LeaveRequestService } from './leave-request.service';
import { LeaveTypeService } from './leave-type.service';
import { LeaveController } from './leave.controller';

@Module({
  imports: [AdministrationModule, EmployeesModule],
  controllers: [LeaveController],
  providers: [EntitlementService, LeaveCalendarService, LeaveRequestService, LeaveTypeService],
  exports: [EntitlementService, LeaveRequestService],
})
export class LeaveModule {}
