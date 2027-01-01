import { ApiProperty } from '@nestjs/swagger';
import { IsUUID, Matches } from 'class-validator';
import { FilterIds, buildSearchQuery } from '@api/common/http/list-query';
import { MONTH_PATTERN } from '@api/common/datetime/date';
import { AttendanceDayDto } from './attendance.dto';

const LEAVE_DAY_PARTS = ['FULL_DAY', 'MORNING', 'AFTERNOON'] as const;

const SORT_FIELDS = [
  'fullName',
  'departmentName',
  'workedDays',
  'absentDays',
  'incompleteDays',
  'lateArrivals',
  'paidLeaveDays',
  'unpaidLeaveDays',
  'overtimeHours',
] as const;
export type TimesheetSortField = (typeof SORT_FIELDS)[number];

export class ListTimesheetsQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @ApiProperty({ example: '2027-03', pattern: MONTH_PATTERN.source })
  @Matches(MONTH_PATTERN)
  readonly month!: string;

  @FilterIds()
  readonly departmentId?: string[];
}

export class TimesheetParamDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly employeeId!: string;

  @ApiProperty({ example: '2027-03', pattern: MONTH_PATTERN.source })
  @Matches(MONTH_PATTERN)
  readonly month!: string;
}

export class TimesheetLeaveDto {
  @ApiProperty({ format: 'uuid' })
  readonly leaveTypeId!: string;

  @ApiProperty({ example: 'Phép năm' })
  readonly leaveTypeName!: string;

  @ApiProperty()
  readonly paid!: boolean;

  @ApiProperty({ example: '1.5' })
  readonly days!: string;
}

class TimesheetPeriodDto {
  @ApiProperty({ example: '2027-03' })
  readonly month!: string;

  @ApiProperty({ format: 'date', description: 'The first day of the pay period.' })
  readonly from!: string;

  @ApiProperty({ format: 'date', description: 'The last day of the pay period.' })
  readonly to!: string;

  @ApiProperty({
    format: 'date',
    nullable: true,
    type: String,
    description: 'The last day counted; null on the first day of the current period.',
  })
  readonly countedTo!: string | null;

  @ApiProperty({ description: 'True for the current period, which counts up to yesterday.' })
  readonly provisional!: boolean;

  @ApiProperty({ example: 23, description: 'Working days of the whole period.' })
  readonly monthWorkingDays!: number;
}

export class TimesheetDto extends TimesheetPeriodDto {
  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly employeeCode!: string;

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty()
  readonly departmentName!: string;

  @ApiProperty({
    example: 13,
    description: 'Counted working days from the start date to the last working day.',
  })
  readonly workingDays!: number;

  @ApiProperty({ description: 'Public holidays on Monday to Friday, in the same period.' })
  readonly publicHolidays!: number;

  @ApiProperty({ example: '19.5' })
  readonly workedDays!: string;

  @ApiProperty({ example: '0.5' })
  readonly absentDays!: string;

  @ApiProperty({ example: '1' })
  readonly incompleteDays!: string;

  @ApiProperty()
  readonly lateArrivals!: number;

  @ApiProperty({ example: '1.5' })
  readonly paidLeaveDays!: string;

  @ApiProperty({ example: '0' })
  readonly unpaidLeaveDays!: string;

  @ApiProperty({ type: [TimesheetLeaveDto], description: 'Only the types with days.' })
  readonly leaveDays!: TimesheetLeaveDto[];

  @ApiProperty({ example: '6.83' })
  readonly weekdayOvertimeHours!: string;

  @ApiProperty({ example: '4.00' })
  readonly restDayOvertimeHours!: string;

  @ApiProperty({ example: '0.00' })
  readonly publicHolidayOvertimeHours!: string;

  @ApiProperty({
    type: [String],
    format: 'date',
    description: 'Days of full-day leave with a check-in; they count as leave.',
  })
  readonly checkedInOnLeaveDates!: string[];
}

export class MissingCheckOutDto {
  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty({ format: 'date' })
  readonly date!: string;
}

export class TimesheetMonthDto extends TimesheetPeriodDto {
  @ApiProperty({ description: 'Pending correction requests of the counted days.' })
  readonly pendingCorrections!: number;

  @ApiProperty({ description: 'Pending overtime requests of the counted days.' })
  readonly pendingOvertime!: number;

  @ApiProperty({
    description:
      'Pending leave requests, and pending requests to cancel leave, that touch a counted day.',
  })
  readonly pendingLeave!: number;

  @ApiProperty({ type: [MissingCheckOutDto] })
  readonly missingCheckOuts!: MissingCheckOutDto[];

  @ApiProperty({ description: 'True when nothing is pending or missing and a day is counted.' })
  readonly canExport!: boolean;
}

export class TimesheetDayLeaveDto {
  @ApiProperty({ example: 'Phép năm' })
  readonly leaveTypeName!: string;

  @ApiProperty()
  readonly paid!: boolean;

  @ApiProperty({ enum: LEAVE_DAY_PARTS, enumName: 'LeaveDayPart' })
  readonly part!: (typeof LEAVE_DAY_PARTS)[number];
}

export class TimesheetDayDto extends AttendanceDayDto {
  @ApiProperty({ type: [TimesheetDayLeaveDto], description: 'Approved leave of the day.' })
  readonly leaves!: TimesheetDayLeaveDto[];

  @ApiProperty({ description: 'Counted overtime, in whole minutes.' })
  readonly overtimeMinutes!: number;
}

export class EmployeeTimesheetDto {
  @ApiProperty({ type: TimesheetDto })
  readonly timesheet!: TimesheetDto;

  @ApiProperty({
    description: 'True when the logged-in user may correct the days directly: never their own.',
  })
  readonly canCorrect!: boolean;

  @ApiProperty({ type: [TimesheetDayDto], description: 'The counted days, oldest first.' })
  readonly days!: TimesheetDayDto[];
}
