import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { WorkingCalendarEntryType } from '@api/generated/prisma/enums';

/** A public holiday or day off (DAY_OFF), or a make-up working day (WORKING_DAY) (BRD 5.1). */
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

/** The body that adds or changes a working calendar entry. */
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
