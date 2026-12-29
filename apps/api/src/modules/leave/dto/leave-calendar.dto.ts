import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { CalendarDayType } from '@api/common/datetime/calendar-day';

const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export class LeaveCalendarMonthParamDto {
  @ApiProperty({ example: '2027-09', pattern: MONTH_PATTERN.source })
  @Matches(MONTH_PATTERN)
  readonly month!: string;
}

export class LeaveCalendarDayDto {
  @ApiProperty({ format: 'date' })
  readonly date!: string;

  @ApiProperty({ enum: CalendarDayType, enumName: 'CalendarDayType' })
  readonly type!: CalendarDayType;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'Quốc khánh',
    description: 'Set for a public holiday and a make-up working day.',
  })
  readonly name!: string | null;
}

export class LeaveCalendarTypeDto {
  @ApiProperty({ example: 'Phép năm' })
  readonly name!: string;

  @ApiProperty({ example: '#c25700' })
  readonly color!: string;
}

export class LeaveCalendarItemDto {
  @ApiProperty({ format: 'uuid' })
  readonly leaveRequestId!: string;

  @ApiProperty()
  readonly employeeName!: string;

  @ApiProperty({
    format: 'uuid',
    type: String,
    nullable: true,
    description: 'Null when an Employee asks.',
  })
  readonly departmentId!: string | null;

  @ApiProperty({
    format: 'uuid',
    type: String,
    nullable: true,
    description: 'Null when an Employee asks.',
  })
  readonly positionId!: string | null;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({ format: 'date' })
  readonly endDate!: string;

  @ApiProperty({
    type: LeaveCalendarTypeDto,
    nullable: true,
    description: 'Null when an Employee asks.',
  })
  readonly leaveType!: LeaveCalendarTypeDto | null;
}

export class LeaveCalendarBirthdayDto {
  @ApiProperty({ format: 'date', description: 'In the year shown; never the date of birth.' })
  readonly date!: string;

  @ApiProperty()
  readonly employeeName!: string;

  @ApiProperty({
    format: 'uuid',
    type: String,
    nullable: true,
    description: 'Null when an Employee asks.',
  })
  readonly departmentId!: string | null;

  @ApiProperty({
    format: 'uuid',
    type: String,
    nullable: true,
    description: 'Null when an Employee asks.',
  })
  readonly positionId!: string | null;
}

export class LeaveCalendarMonthDto {
  @ApiProperty({ example: '2027-09' })
  readonly month!: string;

  @ApiProperty({
    type: [LeaveCalendarDayDto],
    description:
      'Whole weeks, Monday to Sunday, so the first and last days may be of other months.',
  })
  readonly days!: LeaveCalendarDayDto[];

  @ApiProperty({ type: [LeaveCalendarItemDto] })
  readonly leaves!: LeaveCalendarItemDto[];

  @ApiProperty({ type: [LeaveCalendarBirthdayDto] })
  readonly birthdays!: LeaveCalendarBirthdayDto[];
}
