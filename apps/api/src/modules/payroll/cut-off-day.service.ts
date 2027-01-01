import { Injectable } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { LockArea, takeLock } from '@api/common/database/advisory-lock';
import { PrismaService } from '@api/common/database/prisma.service';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { CutOffDayQueries, refusePastPeriod, toCutOffDayDto } from './cut-off-day.queries';
import type { CutOffDayDto, SaveCutOffDayDto } from './dto/cut-off-day.dto';

@Injectable()
export class CutOffDayService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly queries: CutOffDayQueries,
  ) {}

  /** Replaces the change of the same period and those planned for later ones. */
  async save(input: SaveCutOffDayDto, actor: CurrentUser): Promise<CutOffDayDto> {
    const { fromMonth, cutOffDay } = input;
    const actorAccountId = await findAccountId(this.prisma, actor);
    return this.prisma.transaction(async () => {
      await takeLock(this.prisma, LockArea.PAYROLL_SETTINGS);
      refusePastPeriod(fromMonth, await this.queries.listAll());
      const where = { fromMonth: { gte: fromMonth } };
      const replaced = await this.prisma.payPeriodCutOff.findMany({ where });
      await this.prisma.payPeriodCutOff.deleteMany({ where });
      const created = await this.prisma.payPeriodCutOff.create({
        data: { fromMonth, cutOffDay },
      });
      await this.auditLog.recordMany([
        ...replaced.map((old) => ({
          actorAccountId,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.PAY_PERIOD_CUT_OFF,
          entityId: old.id,
          changes: listChanges({ fromMonth: old.fromMonth, cutOffDay: old.cutOffDay }, null),
        })),
        {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.PAY_PERIOD_CUT_OFF,
          entityId: created.id,
          changes: listChanges(null, { fromMonth, cutOffDay }),
        },
      ]);
      return toCutOffDayDto(created);
    });
  }
}
