import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsNotEmpty, IsString, IsUUID, Matches, MaxLength } from 'class-validator';
import { TIME_OF_DAY_PATTERN } from '@api/common/http/time-of-day';

/** A working shift (BRD 5.1). */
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

/** The body that adds or changes a shift. */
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

/** The shift of an employee from a date (BRD 5.1). */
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

/** The body that gives an employee a shift from a date, today or later. */
export class AssignShiftDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly shiftId!: string;

  @ApiProperty({ format: 'date', description: 'Today or later, in Asia/Ho_Chi_Minh.' })
  @IsDateString({ strict: true })
  readonly effectiveFrom!: string;
}
