import { Module } from '@nestjs/common';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { EntitlementQueries } from './entitlement.queries';
import { EntitlementService } from './entitlement.service';
import { LeaveCalendarQueries } from './leave-calendar.queries';
import { LeaveProfileQueries } from './leave-profile.queries';
import { LeaveRequestQueries } from './leave-request.queries';
import { LeaveRequestService } from './leave-request.service';
import { LeaveTypeQueries } from './leave-type.queries';
import { LeaveTypeService } from './leave-type.service';
import { LeaveController } from './leave.controller';

@Module({
  imports: [AdministrationModule],
  controllers: [LeaveController],
  providers: [
    EntitlementService,
    EntitlementQueries,
    LeaveCalendarQueries,
    LeaveProfileQueries,
    LeaveRequestService,
    LeaveRequestQueries,
    LeaveTypeService,
    LeaveTypeQueries,
  ],
  exports: [EntitlementService, EntitlementQueries, LeaveRequestService, LeaveRequestQueries],
})
export class LeaveModule {}
