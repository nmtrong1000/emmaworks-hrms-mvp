import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { TIME_OF_DAY_PATTERN } from '@api/common/datetime/time';
import { buildSearchQuery } from '@api/common/http/list-query';

const SHIFT_SORT_FIELDS = ['name', 'startTime', 'employeeCount'] as const;
export type ShiftSortField = (typeof SHIFT_SORT_FIELDS)[number];

export class ShiftDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ example: 'Ca hành chính' })
  readonly name!: string;

  @ApiProperty({ example: '08:00', description: 'HH:mm, Asia/Ho_Chi_Minh.' })
  readonly startTime!: string;

  @ApiProperty({ example: '17:00', description: 'HH:mm, after startTime.' })
  readonly endTime!: string;

  @ApiProperty({ description: 'Employees on the shift today.' })
  readonly employeeCount!: number;
}

export class ListShiftsQueryDto extends buildSearchQuery(SHIFT_SORT_FIELDS) {}

export class SaveShiftDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly name!: string;

  @ApiProperty({ example: '08:00', pattern: TIME_OF_DAY_PATTERN.source })
  @Matches(TIME_OF_DAY_PATTERN)
  readonly startTime!: string;

  @ApiProperty({ example: '17:00', pattern: TIME_OF_DAY_PATTERN.source })
  @Matches(TIME_OF_DAY_PATTERN)
  readonly endTime!: string;
}
