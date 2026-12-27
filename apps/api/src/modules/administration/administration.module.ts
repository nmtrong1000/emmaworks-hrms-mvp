import { Module } from '@nestjs/common';
import { AdministrationController } from './administration.controller';
import { AdministrationQueries } from './administration.queries';
import { AdministrationService } from './administration.service';
import { CognitoUserDirectory, UserDirectory } from './adapter/user-directory';
import { CompanyDetailsQueries } from './company-details.queries';
import { CompanyDetailsService } from './company-details.service';
import { DepartmentQueries } from './department.queries';
import { DepartmentService } from './department.service';
import { PositionQueries } from './position.queries';
import { PositionService } from './position.service';
import { ShiftQueries } from './shift.queries';
import { ShiftService } from './shift.service';
import { WorkingCalendarQueries } from './working-calendar.queries';
import { WorkingCalendarService } from './working-calendar.service';

@Module({
  controllers: [AdministrationController],
  providers: [
    AdministrationService,
    AdministrationQueries,
    WorkingCalendarService,
    WorkingCalendarQueries,
    CompanyDetailsService,
    CompanyDetailsQueries,
    DepartmentService,
    DepartmentQueries,
    PositionService,
    PositionQueries,
    ShiftService,
    ShiftQueries,
    { provide: UserDirectory, useClass: CognitoUserDirectory },
  ],
  exports: [AdministrationService, AdministrationQueries, WorkingCalendarQueries],
})
export class AdministrationModule {}
