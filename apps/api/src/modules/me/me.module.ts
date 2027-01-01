import { Module } from '@nestjs/common';
import { AttendanceModule } from '@api/modules/attendance/attendance.module';
import { ContractsModule } from '@api/modules/contracts/contracts.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { LeaveModule } from '@api/modules/leave/leave.module';
import { PayrollModule } from '@api/modules/payroll/payroll.module';
import { MeController } from './me.controller';

@Module({
  imports: [EmployeesModule, AttendanceModule, LeaveModule, ContractsModule, PayrollModule],
  controllers: [MeController],
})
export class MeModule {}
