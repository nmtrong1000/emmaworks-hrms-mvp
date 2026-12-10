import { Module } from '@nestjs/common';
import { AuditLogModule } from '@api/common/audit-log/audit-log.module';
import { ConfigModule } from '@api/common/config/config.module';
import { CryptoModule } from '@api/common/crypto/crypto.module';
import { FilesModule } from '@api/common/files/files.module';
import { DatabaseModule } from '@api/common/database/database.module';
import { LoggingModule } from '@api/common/logging/logging.module';
import { MailModule } from '@api/common/mail/mail.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { CleanupJob } from './cleanup.job';
import { CheckoutReminderJob } from './checkout-reminder.job';

/** HLD C2 "Scheduled Jobs": the modules the jobs use, without HTTP. */
@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    CryptoModule,
    FilesModule,
    AuditLogModule,
    MailModule,
    EmployeesModule,
  ],
  providers: [CleanupJob, CheckoutReminderJob],
})
export class JobsModule {}
