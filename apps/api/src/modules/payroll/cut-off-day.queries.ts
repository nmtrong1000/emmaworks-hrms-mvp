import { Injectable } from '@nestjs/common';
import { getToday } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import {
  type CutOff,
  findPayPeriodOn,
  getNextPayPeriod,
  getPayPeriod,
} from '@api/common/pay-periods/pay-period';
import type { PayPeriodCutOff, Prisma } from '@api/generated/prisma/client';
import {
  type CutOffDayDto,
  type CutOffDaySortField,
  type CutOffPreviewDto,
  type ListCutOffDaysQueryDto,
  type PayPeriodDto,
  PeriodLength,
  type SaveCutOffDayDto,
} from './dto/cut-off-day.dto';
import { PayrollErrorCode } from './payroll.errors';

const SORT_COLUMNS: SortColumns<
  CutOffDaySortField,
  Prisma.PayPeriodCutOffOrderByWithRelationInput
> = {
  fromMonth: (direction) => ({ fromMonth: direction }),
};

export function toCutOffDayDto({ id, fromMonth, cutOffDay }: PayPeriodCutOff): CutOffDayDto {
  return { id, fromMonth, cutOffDay };
}

export function refusePastPeriod(fromMonth: string, cutOffs: readonly CutOff[]): void {
  // The timesheet of a period that is over may be exported already.
  if (fromMonth < findPayPeriodOn(getToday(), cutOffs).month) {
    throw new BusinessException(
      PayrollErrorCode.CUT_OFF_IN_PAST,
      'The first period is the current one or a later one',
    );
  }
}

@Injectable()
export class CutOffDayQueries {
  constructor(private readonly prisma: PrismaService) {}

  listAll(): Promise<CutOff[]> {
    return this.prisma.payPeriodCutOff.findMany({
      select: { fromMonth: true, cutOffDay: true },
      orderBy: { fromMonth: 'asc' },
    });
  }

  async list(query: ListCutOffDaysQueryDto): Promise<Paged<CutOffDayDto>> {
    const [cutOffs, total] = await Promise.all([
      this.prisma.payPeriodCutOff.findMany({
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ fromMonth: 'desc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.payPeriodCutOff.count(),
    ]);
    return Paged.of(cutOffs.map(toCutOffDayDto), total, query);
  }

  async getCurrentPeriod(): Promise<PayPeriodDto> {
    return findPayPeriodOn(getToday(), await this.listAll());
  }

  async preview(input: SaveCutOffDayDto): Promise<CutOffPreviewDto> {
    const saved = await this.listAll();
    refusePastPeriod(input.fromMonth, saved);
    const cutOffs: CutOff[] = [
      ...saved.filter(({ fromMonth }) => fromMonth < input.fromMonth),
      input,
    ];
    const firstPeriod = getPayPeriod(input.fromMonth, cutOffs);
    const usual = getPayPeriod(input.fromMonth, [
      { fromMonth: '0000-01', cutOffDay: input.cutOffDay },
    ]);
    return {
      firstPeriod,
      nextPeriod: getNextPayPeriod(input.fromMonth, cutOffs),
      firstPeriodLength:
        firstPeriod.from === usual.from
          ? PeriodLength.SAME
          : firstPeriod.from > usual.from
            ? PeriodLength.SHORTER
            : PeriodLength.LONGER,
    };
  }
}
