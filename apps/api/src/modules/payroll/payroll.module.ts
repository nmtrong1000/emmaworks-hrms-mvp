import { Module } from '@nestjs/common';
import { CutOffDayQueries } from './cut-off-day.queries';
import { CutOffDayService } from './cut-off-day.service';
import { PayrollController } from './payroll.controller';
import { RateSetQueries } from './rate-set.queries';
import { RateSetService } from './rate-set.service';
import { TaxInsuranceQueries } from './tax-insurance.queries';
import { TaxInsuranceService } from './tax-insurance.service';

@Module({
  controllers: [PayrollController],
  providers: [
    CutOffDayService,
    CutOffDayQueries,
    RateSetService,
    RateSetQueries,
    TaxInsuranceService,
    TaxInsuranceQueries,
  ],
  exports: [TaxInsuranceService, TaxInsuranceQueries],
})
export class PayrollModule {}
