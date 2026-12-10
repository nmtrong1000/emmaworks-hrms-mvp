import { Module } from '@nestjs/common';
import { AdministrationController } from './administration.controller';
import { AdministrationService } from './administration.service';
import { CognitoUserDirectory, UserDirectory } from './adapter/user-directory';
import { WorkingCalendarService } from './working-calendar.service';

@Module({
  controllers: [AdministrationController],
  providers: [
    AdministrationService,
    WorkingCalendarService,
    { provide: UserDirectory, useClass: CognitoUserDirectory },
  ],
  exports: [AdministrationService, WorkingCalendarService],
})
export class AdministrationModule {}
