import { Injectable } from '@nestjs/common';
import { canEdit } from '@api/common/auth/approver';
import { getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { ColumnCipher } from '@api/common/crypto/column-cipher';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';
import { PrismaService } from '@api/common/database/prisma.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { findPayPeriodOn } from '@api/common/pay-periods/pay-period';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { CutOffDayQueries } from './cut-off-day.queries';
import type { EmployeeTaxInsuranceDto, SaveTaxInsuranceDto } from './dto/tax-insurance.dto';
import { PayrollErrorCode } from './payroll.errors';
import { TaxInsuranceQueries } from './tax-insurance.queries';

@Injectable()
export class TaxInsuranceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cipher: ColumnCipher,
    private readonly auditLog: AuditLogService,
    private readonly queries: TaxInsuranceQueries,
    private readonly cutOffDayQueries: CutOffDayQueries,
  ) {}

  async save(
    employeeId: string,
    input: SaveTaxInsuranceDto,
    user: CurrentUser,
  ): Promise<EmployeeTaxInsuranceDto> {
    const approver = await getApprover(this.prisma, user);
    if (!canEdit(approver, employeeId)) {
      throw new BusinessException(
        PayrollErrorCode.NOT_EDITABLE,
        'The tax and insurance data of this person is not changed directly by you',
      );
    }
    await this.applyChange(employeeId, input, approver.accountId);
    return this.queries.getOfEmployee(employeeId, user);
  }

  async refuseBeforeStart({ fromMonth }: SaveTaxInsuranceDto, startDate: string): Promise<void> {
    const firstPeriod = findPayPeriodOn(startDate, await this.cutOffDayQueries.listAll());
    if (fromMonth < firstPeriod.month) {
      throw new BusinessException(
        PayrollErrorCode.BEFORE_START_DATE,
        'The employee had not started in this pay period',
      );
    }
  }

  /** Whether the user may change it is checked by the caller. */
  async applyChange(
    employeeId: string,
    change: SaveTaxInsuranceDto,
    actorAccountId: string | null,
  ): Promise<void> {
    await this.prisma.transaction(async () => {
      await takeLock(this.prisma, LockArea.PAYROLL_SETTINGS);
      await this.refuseBeforeStart(change, await this.queries.getStartDate(employeeId));
      await this.write(employeeId, change, actorAccountId);
    });
  }

  private async write(
    employeeId: string,
    { fromMonth, dependants, insuranceSalary }: SaveTaxInsuranceDto,
    actorAccountId: string | null,
  ): Promise<void> {
    const key = { employeeId_fromMonth: { employeeId, fromMonth } };
    const before = await this.prisma.employeeTaxInsurance.findUnique({ where: key });
    const oldSalary =
      before === null || before.insuranceSalary === null
        ? null
        : this.cipher.decrypt(before.insuranceSalary);
    const changes = listChanges(
      before === null
        ? null
        : { fromMonth, dependants: before.dependants, insuranceSalary: oldSalary },
      { fromMonth, dependants, insuranceSalary },
    );
    if (changes.length === 0) {
      return;
    }
    const data = {
      dependants,
      insuranceSalary: insuranceSalary === null ? null : this.cipher.encrypt(insuranceSalary),
    };
    const saved = await this.prisma.employeeTaxInsurance.upsert({
      where: key,
      create: { employeeId, fromMonth, ...data },
      update: data,
    });
    await this.auditLog.record({
      actorAccountId,
      action: before === null ? AuditAction.CREATE : AuditAction.UPDATE,
      entityType: AuditEntityType.EMPLOYEE_TAX_INSURANCE,
      entityId: saved.id,
      employeeId,
      // The log says that the amount changed, never what it is.
      changes: changes.map((change) =>
        change.field === 'insuranceSalary' ? { ...change, old: null, new: null } : change,
      ),
    });
  }
}
