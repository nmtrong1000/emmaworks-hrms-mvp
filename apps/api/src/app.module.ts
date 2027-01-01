import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { AuditLogModule } from './common/audit-log/audit-log.module';
import { AuthModule } from './common/auth/auth.module';
import { ConfigModule } from './common/config/config.module';
import { CryptoModule } from '@api/common/crypto/crypto.module';
import { FilesModule } from '@api/common/files/files.module';
import { DatabaseModule } from './common/database/database.module';
import { HealthModule } from './common/health/health.module';
import { EnvelopeInterceptor } from './common/http/envelope.interceptor';
import { HttpExceptionFilter } from './common/http/http-exception.filter';
import { noStoreMiddleware } from './common/http/no-store.middleware';
import { createValidationPipe } from './common/http/validation';
import { LoggingModule } from './common/logging/logging.module';
import { MailModule } from './common/mail/mail.module';
import { requestIdMiddleware } from './common/logging/request-id.middleware';
import { AdministrationModule } from './modules/administration/administration.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { AttendanceModule } from './modules/attendance/attendance.module';
import { LeaveModule } from './modules/leave/leave.module';
import { ContractsModule } from './modules/contracts/contracts.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { MeModule } from './modules/me/me.module';
import { ReportsModule } from './modules/reports/reports.module';

@Module({
  imports: [
    ConfigModule,
    LoggingModule,
    DatabaseModule,
    CryptoModule,
    FilesModule,
    AuditLogModule,
    MailModule,
    AuthModule,
    HealthModule,
    AdministrationModule,
    EmployeesModule,
    AttendanceModule,
    LeaveModule,
    ContractsModule,
    PayrollModule,
    ReportsModule,
    MeModule,
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(requestIdMiddleware, noStoreMiddleware).forRoutes('*path');
  }
}
