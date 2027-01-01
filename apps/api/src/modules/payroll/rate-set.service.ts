import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  type AuditChange,
  AuditLogService,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { parseDay } from '@api/common/datetime/date';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { PrismaService } from '@api/common/database/prisma.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { RequestValidationException } from '@api/common/http/validation';
import type { PayrollRateSet } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import type { RateSetDto, SaveRateSetDto } from './dto/rate-set.dto';
import { areBracketsInOrder, formatTaxBrackets } from './helpers/tax-brackets';
import { PayrollErrorCode } from './payroll.errors';
import { RateSetQueries, readRateSet } from './rate-set.queries';

function toColumns({ taxBrackets, effectiveFrom, ...values }: SaveRateSetDto) {
  if (!areBracketsInOrder(taxBrackets)) {
    throw new RequestValidationException([{ field: 'taxBrackets', code: 'inOrder' }]);
  }
  return {
    ...values,
    effectiveFrom: parseDay(effectiveFrom),
    taxBrackets: taxBrackets.map(({ upTo, rate }) => ({ upTo, rate })),
  };
}

function listRateSetChanges(
  before: PayrollRateSet | null,
  after: PayrollRateSet | null,
): AuditChange[] {
  const toSnapshot = (rateSet: PayrollRateSet) => {
    const { taxBrackets, ...values } = readRateSet(rateSet);
    return { ...values, taxBrackets: formatTaxBrackets(taxBrackets) };
  };
  return listChanges(
    before === null ? null : toSnapshot(before),
    after === null ? null : toSnapshot(after),
  );
}

@Injectable()
export class RateSetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly queries: RateSetQueries,
  ) {}

  async create(input: SaveRateSetDto, actor: CurrentUser): Promise<RateSetDto> {
    const data = toColumns(input);
    return this.save(actor, AuditAction.CREATE, async () => ({
      before: null,
      after: await this.prisma.payrollRateSet.create({ data }),
    }));
  }

  async update(id: string, input: SaveRateSetDto, actor: CurrentUser): Promise<RateSetDto> {
    const data = toColumns(input);
    return this.save(actor, AuditAction.UPDATE, async () => {
      const before = await this.findRateSet(id);
      if (data.effectiveFrom > before.effectiveFrom) {
        await this.refuseEarliest(before);
      }
      return { before, after: await this.prisma.payrollRateSet.update({ where: { id }, data }) };
    });
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    await this.prisma.transaction(async () => {
      await takeLock(this.prisma, LockArea.PAYROLL_SETTINGS);
      const before = await this.findRateSet(id);
      await this.refuseEarliest(before);
      await this.prisma.payrollRateSet.delete({ where: { id } });
      await this.auditLog.record({
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.PAYROLL_RATE_SET,
        entityId: id,
        changes: listRateSetChanges(before, null),
      });
    });
  }

  private async save(
    actor: CurrentUser,
    action: AuditAction,
    write: () => Promise<{ before: PayrollRateSet | null; after: PayrollRateSet }>,
  ): Promise<RateSetDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      const saved = await this.prisma.transaction(async () => {
        await takeLock(this.prisma, LockArea.PAYROLL_SETTINGS);
        const { before, after } = await write();
        const changes = listRateSetChanges(before, after);
        if (changes.length > 0) {
          await this.auditLog.record({
            actorAccountId,
            action,
            entityType: AuditEntityType.PAYROLL_RATE_SET,
            entityId: after.id,
            changes,
          });
        }
        return after;
      });
      return await this.queries.toRateSetDto(saved);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('Another set applies from this date');
      }
      throw error;
    }
  }

  private async findRateSet(id: string): Promise<PayrollRateSet> {
    const rateSet = await this.prisma.payrollRateSet.findUnique({ where: { id } });
    if (rateSet === null) {
      throw new NotFoundException('No such set of rates');
    }
    return rateSet;
  }

  /** The periods up to the next set would have no rates. */
  private async refuseEarliest({ effectiveFrom }: PayrollRateSet): Promise<void> {
    const earlier = await this.prisma.payrollRateSet.count({
      where: { effectiveFrom: { lt: effectiveFrom } },
    });
    if (earlier === 0) {
      throw new BusinessException(
        PayrollErrorCode.LAST_RATE_SET,
        'The earliest set stays, as the first periods use it',
      );
    }
  }
}
