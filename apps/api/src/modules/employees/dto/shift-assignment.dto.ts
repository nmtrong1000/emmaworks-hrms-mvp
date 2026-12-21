import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, IsUUID } from 'class-validator';
import { FilterDay, FilterIds, buildSearchQuery } from '@api/common/http/list-query';

const ASSIGNMENT_SORT_FIELDS = ['shiftName', 'effectiveFrom'] as const;
export type AssignmentSortField = (typeof ASSIGNMENT_SORT_FIELDS)[number];

export class ListShiftAssignmentsQueryDto extends buildSearchQuery(ASSIGNMENT_SORT_FIELDS) {
  @FilterIds()
  readonly shiftId?: string[];

  @FilterDay()
  readonly from?: string;

  @FilterDay()
  readonly to?: string;
}

export class ShiftAssignmentDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'date' })
  readonly effectiveFrom!: string;

  @ApiProperty({ format: 'uuid' })
  readonly shiftId!: string;

  @ApiProperty()
  readonly shiftName!: string;

  @ApiProperty({ example: '08:00' })
  readonly startTime!: string;

  @ApiProperty({ example: '17:00' })
  readonly endTime!: string;
}

export class AssignShiftDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly shiftId!: string;

  @ApiProperty({ format: 'date', description: 'Today or later, in Asia/Ho_Chi_Minh.' })
  @IsDateString({ strict: true })
  readonly effectiveFrom!: string;
}
