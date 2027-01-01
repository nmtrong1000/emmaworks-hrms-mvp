import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Matches, Max, Min, ValidateIf } from 'class-validator';
import { buildSortedQuery } from '@api/common/http/list-query';
import { MONTH_PATTERN } from '@api/common/datetime/date';

const SORT_FIELDS = ['fromMonth'] as const;
export type CutOffDaySortField = (typeof SORT_FIELDS)[number];

export class ListCutOffDaysQueryDto extends buildSortedQuery(SORT_FIELDS) {}

export class PayPeriodDto {
  @ApiProperty({ example: '2027-03', description: 'The month that names the period.' })
  readonly month!: string;

  @ApiProperty({ format: 'date', example: '2027-02-26' })
  readonly from!: string;

  @ApiProperty({ format: 'date', example: '2027-03-25' })
  readonly to!: string;
}

export class SaveCutOffDayDto {
  @ApiProperty({
    example: '2027-04',
    pattern: MONTH_PATTERN.source,
    description: 'The first pay period it applies to: the current one or a later one.',
  })
  @Matches(MONTH_PATTERN)
  readonly fromMonth!: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 1,
    maximum: 28,
    description: 'Null is the end of the month.',
  })
  @ValidateIf((_object, value) => value !== null)
  @IsInt()
  @Min(1)
  @Max(28)
  readonly cutOffDay!: number | null;
}

export class CutOffDayDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ example: '2027-04' })
  readonly fromMonth!: string;

  @ApiProperty({ type: Number, nullable: true, description: 'Null is the end of the month.' })
  readonly cutOffDay!: number | null;
}

export const PeriodLength = {
  SHORTER: 'SHORTER',
  SAME: 'SAME',
  LONGER: 'LONGER',
} as const;
export type PeriodLength = (typeof PeriodLength)[keyof typeof PeriodLength];

export class CutOffPreviewDto {
  @ApiProperty({ type: PayPeriodDto })
  readonly firstPeriod!: PayPeriodDto;

  @ApiProperty({ type: PayPeriodDto })
  readonly nextPeriod!: PayPeriodDto;

  @ApiProperty({
    enum: PeriodLength,
    enumName: 'PeriodLength',
    description: 'The first period next to a usual one with this cut-off day.',
  })
  readonly firstPeriodLength!: PeriodLength;
}
