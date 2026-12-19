import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { FilterDay, FilterValues, buildSearchQuery } from '@api/common/http/list-query';
import { WorkingCalendarEntryType } from '@api/generated/prisma/enums';

const SORT_FIELDS = ['name', 'type', 'startDate', 'days'] as const;
export type WorkingCalendarSortField = (typeof SORT_FIELDS)[number];

export class WorkingCalendarEntryDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ example: 'Tết Nguyên đán' })
  readonly name!: string;

  @ApiProperty({ enum: WorkingCalendarEntryType, enumName: 'WorkingCalendarEntryType' })
  readonly type!: WorkingCalendarEntryType;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({ format: 'date', description: 'The same as startDate for a WORKING_DAY.' })
  readonly endDate!: string;
}

export class ListWorkingCalendarEntriesQueryDto extends buildSearchQuery(SORT_FIELDS, ['name']) {
  @FilterValues(WorkingCalendarEntryType, 'WorkingCalendarEntryType')
  readonly type?: WorkingCalendarEntryType[];

  @FilterDay()
  readonly from?: string;

  @FilterDay()
  readonly to?: string;
}

export class SaveWorkingCalendarEntryDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly name!: string;

  @ApiProperty({ enum: WorkingCalendarEntryType, enumName: 'WorkingCalendarEntryType' })
  @IsIn(Object.values(WorkingCalendarEntryType))
  readonly type!: WorkingCalendarEntryType;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly startDate!: string;

  @ApiProperty({
    format: 'date',
    description: 'On or after startDate; the same as startDate for a WORKING_DAY.',
  })
  @IsDateString({ strict: true })
  readonly endDate!: string;
}

export class CalendarDayDto {
  @ApiProperty({ format: 'date' })
  readonly date!: string;

  @ApiProperty({ description: 'Monday to Friday that is not a day off, or a make-up working day.' })
  readonly working!: boolean;
}

export class CalendarMonthDto {
  @ApiProperty({ example: '2027-09', pattern: '^\\d{4}-\\d{2}$' })
  readonly month!: string;

  @ApiProperty({ type: [CalendarDayDto] })
  readonly days!: CalendarDayDto[];
}

export class CalendarMonthParamDto {
  @ApiProperty({ example: '2027-09', pattern: '^\\d{4}-(0[1-9]|1[0-2])$' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/)
  readonly month!: string;
}
