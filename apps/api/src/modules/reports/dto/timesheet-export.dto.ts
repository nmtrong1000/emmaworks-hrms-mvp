import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { MONTH_PATTERN } from '@api/common/datetime/date';

export class ExportMonthParamDto {
  @ApiProperty({ example: '2027-03', pattern: MONTH_PATTERN.source })
  @Matches(MONTH_PATTERN)
  readonly month!: string;
}

export class TimesheetExportDto {
  @ApiProperty({ example: 'bang-cong-2027-03.xlsx' })
  readonly fileName!: string;

  @ApiProperty({ format: 'uri' })
  readonly url!: string;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt!: string;
}
