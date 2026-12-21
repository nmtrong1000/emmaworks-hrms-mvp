import { Module } from '@nestjs/common';
import { AdministrationController } from './administration.controller';
import { AdministrationService } from './administration.service';
import { CognitoUserDirectory, UserDirectory } from './adapter/user-directory';
import { DepartmentService } from './department.service';
import { PositionService } from './position.service';
import { ShiftService } from './shift.service';
import { WorkingCalendarService } from './working-calendar.service';

@Module({
  controllers: [AdministrationController],
  providers: [
    AdministrationService,
    WorkingCalendarService,
    DepartmentService,
    PositionService,
    ShiftService,
    { provide: UserDirectory, useClass: CognitoUserDirectory },
  ],
  exports: [AdministrationService, WorkingCalendarService],
})
export class AdministrationModule {}
