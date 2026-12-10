import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ListQueryDto } from '@api/common/http/paged';
import { CalendarDayType } from '@api/modules/administration/working-calendar.service';
import { AttendanceStatus } from '@api/modules/attendance/helpers/day-status';

/** A month as `YYYY-MM`. */
export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

/** One day of an employee's attendance (BRD 5.2). */
export class AttendanceDayDto {
  @ApiProperty({ format: 'date' })
  readonly date!: string;

  @ApiProperty({ enum: CalendarDayType, enumName: 'CalendarDayType' })
  readonly dayType!: CalendarDayType;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Name of the public holiday or make-up working day; null for a normal day.',
  })
  readonly dayName!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'Null when the employee has no shift.',
  })
  readonly shiftName!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    example: '08:00',
    description: 'The shift times the day was judged by: as they were at check-in.',
  })
  readonly shiftStartTime!: string | null;

  @ApiProperty({ nullable: true, type: String, example: '17:00' })
  readonly shiftEndTime!: string | null;

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    description: 'First check-in.',
  })
  readonly checkInAt!: string | null;

  @ApiProperty({
    format: 'date-time',
    nullable: true,
    type: String,
    description: 'Last check-out.',
  })
  readonly checkOutAt!: string | null;

  @ApiProperty({ enum: AttendanceStatus, enumName: 'AttendanceStatus' })
  readonly status!: AttendanceStatus;

  @ApiProperty({
    description: 'Checked in after the shift start, to the minute, on a working day.',
  })
  readonly late!: boolean;
}

/** The days of one month of the logged-in employee, from the start date to today. */
export class AttendanceMonthDto {
  @ApiProperty({ example: '2027-03' })
  readonly month!: string;

  @ApiProperty({ type: [AttendanceDayDto] })
  readonly days!: AttendanceDayDto[];
}

/** One employee in the daily attendance list for HR. */
export class DailyAttendanceItemDto extends AttendanceDayDto {
  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly employeeCode!: string;

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty()
  readonly departmentName!: string;

  @ApiProperty({
    description:
      'True when the logged-in HR user may correct the day: not their own, unless they are the only active HR user.',
  })
  readonly canCorrect!: boolean;
}

export class ListDailyAttendanceQueryDto extends ListQueryDto {
  @ApiProperty({ format: 'date', description: 'Today or earlier.' })
  @IsDateString({ strict: true })
  readonly date!: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly departmentId?: string;

  @ApiPropertyOptional({ enum: AttendanceStatus, enumName: 'AttendanceStatus' })
  @IsOptional()
  @IsIn(Object.values(AttendanceStatus))
  readonly status?: AttendanceStatus;
}

export class AttendanceDayParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly employeeId!: string;

  @ApiProperty({ format: 'date', example: '2027-03-10' })
  @IsDateString({ strict: true })
  readonly date!: string;
}

/** HR's direct correction of a day (BRD 4.2); the note goes to the audit log (BRD 5.2). */
export class CorrectAttendanceDayDto {
  @ApiProperty({ format: 'date-time', example: '2027-03-10T01:00:00.000Z' })
  @IsDateString()
  readonly checkInAt!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  readonly checkOutAt?: string | null;

  @ApiProperty({ maxLength: 1000 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  readonly note!: string;
}

export class MonthParamDto {
  @ApiProperty({ example: '2027-03', pattern: MONTH_PATTERN.source })
  @Matches(MONTH_PATTERN)
  readonly month!: string;
}
