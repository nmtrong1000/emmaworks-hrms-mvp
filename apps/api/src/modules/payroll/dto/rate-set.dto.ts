import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  IsArray,
  IsDateString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { applyDecorators } from '@nestjs/common';
import { buildSortedQuery } from '@api/common/http/list-query';
import { PayPeriodDto } from './cut-off-day.dto';

const RATE = /^(100|[1-9]?[0-9](\.[0-9]{1,2})?)$/;
const AMOUNT = /^(0|[1-9][0-9]{0,11})$/;
const MAX_BRACKETS = 10;

const SORT_FIELDS = ['effectiveFrom'] as const;
export type RateSetSortField = (typeof SORT_FIELDS)[number];

export class ListRateSetsQueryDto extends buildSortedQuery(SORT_FIELDS) {}

function RateField(description: string): PropertyDecorator {
  return applyDecorators(
    ApiProperty({ pattern: RATE.source, example: '1.5', description: `Percent. ${description}` }),
    Matches(RATE),
  );
}

function AmountField(description: string): PropertyDecorator {
  return applyDecorators(
    ApiProperty({
      pattern: AMOUNT.source,
      example: '15500000',
      description: `VND per month. ${description}`,
    }),
    Matches(AMOUNT),
  );
}

export class TaxBracketDto {
  @ApiProperty({
    type: String,
    nullable: true,
    pattern: AMOUNT.source,
    example: '10000000',
    description: 'Highest taxable pay of the bracket; null for the last one.',
  })
  @ValidateIf((_object, value) => value !== null)
  @Matches(AMOUNT)
  readonly upTo!: string | null;

  @RateField('Tax on the part of the pay in this bracket.')
  readonly rate!: string;
}

export class SaveRateSetDto {
  @ApiProperty({ format: 'date', example: '2027-07-01' })
  @IsDateString({ strict: true })
  readonly effectiveFrom!: string;

  @RateField('Social insurance the employee pays.')
  readonly employeeSocialRate!: string;

  @RateField('Health insurance the employee pays.')
  readonly employeeHealthRate!: string;

  @RateField('Unemployment insurance the employee pays.')
  readonly employeeUnemploymentRate!: string;

  @RateField('Social insurance the company pays.')
  readonly employerSocialRate!: string;

  @RateField('Health insurance the company pays.')
  readonly employerHealthRate!: string;

  @RateField('Unemployment insurance the company pays.')
  readonly employerUnemploymentRate!: string;

  @RateField('Union fee the company pays.')
  readonly unionFeeRate!: string;

  @AmountField('Highest insurance salary for social and health insurance.')
  readonly socialHealthCap!: string;

  @AmountField('Highest insurance salary for unemployment insurance.')
  readonly unemploymentCap!: string;

  @AmountField('Taken off taxable pay for the employee.')
  readonly personalDeduction!: string;

  @AmountField('Taken off taxable pay for each dependant.')
  readonly dependantDeduction!: string;

  @ApiProperty({ type: [TaxBracketDto], maxItems: MAX_BRACKETS, description: 'Lowest first.' })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_BRACKETS)
  @ValidateNested({ each: true })
  @Type(() => TaxBracketDto)
  readonly taxBrackets!: TaxBracketDto[];

  @RateField('Flat tax of a probation contract under 3 months.')
  readonly flatTaxRate!: string;

  @AmountField('Lowest payment the flat tax applies to.')
  readonly flatTaxThreshold!: string;
}

export class RateSetDto extends SaveRateSetDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({
    type: PayPeriodDto,
    nullable: true,
    description: 'The first pay period that uses it; null when a later set replaces it before.',
  })
  readonly firstPeriod!: PayPeriodDto | null;
}
