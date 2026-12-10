import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { DateRangeListQueryDto } from '@api/common/http/paged';
import { CorrectionRequestStatus, OvertimeRequestStatus } from '@api/generated/prisma/enums';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const OVERTIME_GROUPS = ['WEEKDAY', 'REST_DAY', 'PUBLIC_HOLIDAY'] as const;

/** The OT groups of BRD 5.3; the accountant applies the pay rate of each. */
export type OvertimeGroup = (typeof OVERTIME_GROUPS)[number];

export class CreateCorrectionRequestDto {
  @ApiProperty({ format: 'date', example: '2027-03-10' })
  @IsDateString({ strict: true })
  readonly workDate!: string;

  @ApiProperty({ format: 'date-time', example: '2027-03-10T01:00:00.000Z' })
  @IsDateString()
  readonly proposedCheckInAt!: string;

  @ApiPropertyOptional({ type: String, format: 'date-time', nullable: true })
  @IsOptional()
  @IsDateString()
  readonly proposedCheckOutAt?: string | null;

  @ApiProperty({ maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  readonly reason!: string;
}

export class CreateOvertimeRequestDto {
  @ApiProperty({ format: 'date', example: '2027-03-10' })
  @IsDateString({ strict: true })
  readonly workDate!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  readonly startAt!: string;

  @ApiProperty({ format: 'date-time' })
  @IsDateString()
  readonly endAt!: string;

  @ApiProperty({ maxLength: 1000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(1000)
  readonly reason!: string;
}

export class RejectRequestDto {
  @ApiProperty({ maxLength: 500 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  readonly reason!: string;
}

export class ListCorrectionRequestsQueryDto extends DateRangeListQueryDto {
  @ApiPropertyOptional({
    enum: CorrectionRequestStatus,
    enumName: 'CorrectionRequestStatus',
  })
  @IsOptional()
  @IsIn(Object.values(CorrectionRequestStatus))
  readonly status?: CorrectionRequestStatus;
}

export class ListOvertimeRequestsQueryDto extends DateRangeListQueryDto {
  @ApiPropertyOptional({ enum: OvertimeRequestStatus, enumName: 'OvertimeRequestStatus' })
  @IsOptional()
  @IsIn(Object.values(OvertimeRequestStatus))
  readonly status?: OvertimeRequestStatus;
}

export class CorrectionRequestDto {
  @ApiProperty({ format: 'uuid' }) readonly id!: string;
  @ApiProperty({ format: 'uuid' }) readonly employeeId!: string;
  @ApiProperty() readonly employeeCode!: string;
  @ApiProperty() readonly employeeName!: string;
  @ApiProperty({ format: 'date' }) readonly workDate!: string;
  @ApiProperty({ format: 'date-time' }) readonly proposedCheckInAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) readonly proposedCheckOutAt!:
    string | null;
  @ApiProperty() readonly reason!: string;
  @ApiProperty({
    enum: CorrectionRequestStatus,
    enumName: 'CorrectionRequestStatus',
  })
  readonly status!: CorrectionRequestStatus;
  @ApiProperty({ type: String, nullable: true }) readonly rejectionReason!: string | null;
  @ApiProperty({ format: 'date-time' }) readonly createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) readonly decidedAt!:
    string | null;
  @ApiProperty() readonly selfApproved!: boolean;
  @ApiProperty() readonly canDecide!: boolean;
}

export class OvertimeRequestDto {
  @ApiProperty({ format: 'uuid' }) readonly id!: string;
  @ApiProperty({ format: 'uuid' }) readonly employeeId!: string;
  @ApiProperty() readonly employeeCode!: string;
  @ApiProperty() readonly employeeName!: string;
  @ApiProperty({ format: 'date' }) readonly workDate!: string;
  @ApiProperty({ format: 'date-time' }) readonly startAt!: string;
  @ApiProperty({ format: 'date-time' }) readonly endAt!: string;
  @ApiProperty() readonly reason!: string;
  @ApiProperty({ enum: OvertimeRequestStatus, enumName: 'OvertimeRequestStatus' })
  readonly status!: OvertimeRequestStatus;
  @ApiProperty({ type: String, nullable: true }) readonly rejectionReason!: string | null;
  @ApiProperty({ format: 'date-time' }) readonly createdAt!: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) readonly decidedAt!:
    string | null;
  @ApiProperty() readonly selfApproved!: boolean;
  @ApiProperty() readonly canDecide!: boolean;
  @ApiProperty({
    description: 'Whole minutes of approved OT between the check-in and the check-out.',
  })
  readonly countedMinutes!: number;
  @ApiProperty({ enum: OVERTIME_GROUPS, enumName: 'OvertimeGroup' })
  readonly group!: OvertimeGroup;
}
