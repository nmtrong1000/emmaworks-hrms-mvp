import { Module } from '@nestjs/common';
import { AuditLogModule } from '@api/common/audit-log/audit-log.module';
import { ConfigModule } from '@api/common/config/config.module';
import { CryptoModule } from '@api/common/crypto/crypto.module';
import { FilesModule } from '@api/common/files/files.module';
import { DatabaseModule } from '@api/common/database/database.module';
import { LoggingModule } from '@api/common/logging/logging.module';
import { MailModule } from '@api/common/mail/mail.module';
import { AdministrationModule } from '@api/modules/administration/administration.module';
import { AttendanceModule } from '@api/modules/attendance/attendance.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { LeaveModule } from '@api/modules/leave/leave.module';
import { ApprovalReminderJob } from './approval-reminder.job';
import { CleanupJob } from './cleanup.job';
import { CheckoutReminderJob } from './checkout-reminder.job';
import { LeaveYearlyJob } from './leave-yearly.job';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    CryptoModule,
    FilesModule,
    AuditLogModule,
    MailModule,
    AdministrationModule,
    EmployeesModule,
    AttendanceModule,
    LeaveModule,
  ],
  providers: [CleanupJob, ApprovalReminderJob, CheckoutReminderJob, LeaveYearlyJob],
})
export class JobsModule {}
