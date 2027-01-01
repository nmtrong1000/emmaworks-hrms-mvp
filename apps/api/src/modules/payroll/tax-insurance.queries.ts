import { Injectable, NotFoundException } from '@nestjs/common';
import { canEdit } from '@api/common/auth/approver';
import { findOwnEmployeeId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { VERSION_DETAILS } from '@api/common/contracts/contract-terms';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { formatDay, formatOptionalDay, getToday } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { findPayPeriodOn } from '@api/common/pay-periods/pay-period';
import { CutOffDayQueries } from './cut-off-day.queries';
import type { EmployeeTaxInsuranceDto } from './dto/tax-insurance.dto';
import { getContractInsuranceSalary } from './helpers/insurance-salary';

@Injectable()
export class TaxInsuranceQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly cutOffDayQueries: CutOffDayQueries,
  ) {}

  async getOfEmployee(employeeId: string, user: CurrentUser): Promise<EmployeeTaxInsuranceDto> {
    const today = getToday();
    const [employee, insuredTypes, cutOffs, approver] = await Promise.all([
      this.prisma.employee.findUnique({
        where: { id: employeeId },
        select: {
          startDate: true,
          lastWorkingDay: true,
          taxInsurance: {
            select: { fromMonth: true, dependants: true, insuranceSalary: true },
            orderBy: { fromMonth: 'desc' },
          },
          contracts: { include: { versions: { include: VERSION_DETAILS } } },
        },
      }),
      this.prisma.allowanceType.findMany({
        where: { inInsuranceSalary: true },
        select: { id: true },
      }),
      this.cutOffDayQueries.listAll(),
      getApprover(this.prisma, user),
    ]);
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    const entries = employee.taxInsurance.map(({ fromMonth, dependants, insuranceSalary }) => ({
      fromMonth,
      dependants,
      insuranceSalary: insuranceSalary === null ? null : this.cipher.decrypt(insuranceSalary),
    }));
    const { month } = findPayPeriodOn(today, cutOffs);
    const current = entries.find(({ fromMonth }) => fromMonth <= month);
    const enteredInsuranceSalary = current?.insuranceSalary ?? null;
    const contractInsuranceSalary = getContractInsuranceSalary(
      employee.contracts,
      formatOptionalDay(employee.lastWorkingDay),
      new Set(insuredTypes.map(({ id }) => id)),
      today,
      this.cipher,
    );
    return {
      dependants: current?.dependants ?? 0,
      insuranceSalary: enteredInsuranceSalary ?? contractInsuranceSalary,
      enteredInsuranceSalary,
      contractInsuranceSalary,
      entries,
      firstMonth: findPayPeriodOn(formatDay(employee.startDate), cutOffs).month,
      canEdit: canEdit(approver, employeeId),
    };
  }

  async getStartDate(employeeId: string): Promise<string> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { startDate: true },
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return formatDay(employee.startDate);
  }

  async getOwn(user: CurrentUser): Promise<EmployeeTaxInsuranceDto> {
    const employeeId = await findOwnEmployeeId(this.prisma, user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return this.getOfEmployee(employeeId, user);
  }
}
