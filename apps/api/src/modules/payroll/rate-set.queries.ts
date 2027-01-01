import { Injectable } from '@nestjs/common';
import { formatDay } from '@api/common/datetime/date';
import { PrismaService } from '@api/common/database/prisma.service';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { type PayPeriod, findPayPeriodOn } from '@api/common/pay-periods/pay-period';
import type { PayrollRateSet, Prisma } from '@api/generated/prisma/client';
import type {
  ListRateSetsQueryDto,
  RateSetDto,
  RateSetSortField,
  SaveRateSetDto,
} from './dto/rate-set.dto';
import { CutOffDayQueries } from './cut-off-day.queries';
import { readTaxBrackets } from './helpers/tax-brackets';

const SORT_COLUMNS: SortColumns<RateSetSortField, Prisma.PayrollRateSetOrderByWithRelationInput> = {
  effectiveFrom: (direction) => ({ effectiveFrom: direction }),
};

export function readRateSet(rateSet: PayrollRateSet): SaveRateSetDto {
  return {
    effectiveFrom: formatDay(rateSet.effectiveFrom),
    employeeSocialRate: rateSet.employeeSocialRate.toString(),
    employeeHealthRate: rateSet.employeeHealthRate.toString(),
    employeeUnemploymentRate: rateSet.employeeUnemploymentRate.toString(),
    employerSocialRate: rateSet.employerSocialRate.toString(),
    employerHealthRate: rateSet.employerHealthRate.toString(),
    employerUnemploymentRate: rateSet.employerUnemploymentRate.toString(),
    unionFeeRate: rateSet.unionFeeRate.toString(),
    socialHealthCap: rateSet.socialHealthCap.toFixed(0),
    unemploymentCap: rateSet.unemploymentCap.toFixed(0),
    personalDeduction: rateSet.personalDeduction.toFixed(0),
    dependantDeduction: rateSet.dependantDeduction.toFixed(0),
    taxBrackets: readTaxBrackets(rateSet.taxBrackets),
    flatTaxRate: rateSet.flatTaxRate.toString(),
    flatTaxThreshold: rateSet.flatTaxThreshold.toFixed(0),
  };
}

@Injectable()
export class RateSetQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cutOffDayQueries: CutOffDayQueries,
  ) {}

  async list(query: ListRateSetsQueryDto): Promise<Paged<RateSetDto>> {
    const [rateSets, total] = await Promise.all([
      this.prisma.payrollRateSet.findMany({
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ effectiveFrom: 'desc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.payrollRateSet.count(),
    ]);
    return Paged.of(await this.toRateSetDtos(rateSets), total, query);
  }

  async toRateSetDto(rateSet: PayrollRateSet): Promise<RateSetDto> {
    const [dto] = await this.toRateSetDtos([rateSet]);
    return dto;
  }

  private async toRateSetDtos(rateSets: readonly PayrollRateSet[]): Promise<RateSetDto[]> {
    const [cutOffs, days] = await Promise.all([
      this.cutOffDayQueries.listAll(),
      this.prisma.payrollRateSet.findMany({ select: { effectiveFrom: true } }),
    ]);
    const starts = days.map(({ effectiveFrom }) => formatDay(effectiveFrom));
    // A period uses the set in force on its last day.
    const findFirstPeriod = (start: string): PayPeriod | null => {
      const period = findPayPeriodOn(start, cutOffs);
      return starts.some((other) => other > start && other <= period.to) ? null : period;
    };
    return rateSets.map((rateSet) =>
      Object.assign(readRateSet(rateSet), {
        id: rateSet.id,
        firstPeriod: findFirstPeriod(formatDay(rateSet.effectiveFrom)),
      }),
    );
  }
}
