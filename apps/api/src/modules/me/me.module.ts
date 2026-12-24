import { Module } from '@nestjs/common';
import { AttendanceModule } from '@api/modules/attendance/attendance.module';
import { ContractsModule } from '@api/modules/contracts/contracts.module';
import { EmployeesModule } from '@api/modules/employees/employees.module';
import { LeaveModule } from '@api/modules/leave/leave.module';
import { MeController } from './me.controller';

@Module({
  imports: [EmployeesModule, AttendanceModule, LeaveModule, ContractsModule],
  controllers: [MeController],
})
export class MeModule {}
