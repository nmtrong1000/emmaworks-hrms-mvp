import { Global, Module } from '@nestjs/common';
import { MailSender, MailService, SesMailSender } from './mail.service';

@Global()
@Module({
  providers: [MailService, { provide: MailSender, useClass: SesMailSender }],
  exports: [MailService],
})
export class MailModule {}
