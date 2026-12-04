import { Module } from '@nestjs/common';
import { AdministrationController } from './administration.controller';
import { AdministrationService } from './administration.service';
import { CognitoUserDirectory, UserDirectory } from './adapter/user-directory';

@Module({
  controllers: [AdministrationController],
  providers: [AdministrationService, { provide: UserDirectory, useClass: CognitoUserDirectory }],
  exports: [AdministrationService],
})
export class AdministrationModule {}
