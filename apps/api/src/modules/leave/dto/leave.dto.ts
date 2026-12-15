import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { DateRangeListQueryDto } from '@api/common/http/paged';
import { DayHalf, LeaveCancelCause, LeaveRequestStatus } from '@api/generated/prisma/enums';
import { HALF_DAYS_PATTERN, LeaveDayPart } from '@api/modules/leave/helpers/leave-days';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Files a request accepts, by content type, with their file name extensions. */
export const ATTACHMENT_CONTENT_TYPES = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type AttachmentContentType = keyof typeof ATTACHMENT_CONTENT_TYPES;

/** Largest attachment, 10 MB, as a profile document. */
export const ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

const ATTACHMENT_FILE_NAME = /^[^\\/\p{Cc}]+\.(pdf|jpg|jpeg|png)$/iu;

/** Whether annual leave can be calculated for the employee. */
export const EntitlementStatus = {
  CALCULATED: 'CALCULATED',
  /** The profile has no gender or no official start date yet. */
  NOT_CALCULATED: 'NOT_CALCULATED',
} as const;
export type EntitlementStatus = (typeof EntitlementStatus)[keyof typeof EntitlementStatus];

export class LeaveBalanceDto {
  @ApiProperty({ example: 2027 })
  readonly year!: number;

  @ApiProperty({ enum: EntitlementStatus, enumName: 'EntitlementStatus' })
  readonly status!: EntitlementStatus;

  @ApiProperty({
    description: 'True when HR entered the days at go-live; they include carry-over.',
  })
  readonly openingBalance!: boolean;

  @ApiProperty({
    description: 'True while HR may still enter or change the opening balance.',
  })
  readonly openingBalanceEditable!: boolean;

  @ApiProperty({
    example: '14',
    description: 'Days granted for the year; "0" when not calculated.',
  })
  readonly entitledDays!: string;

  @ApiProperty({ example: '3', description: 'Unused days carried in from last year.' })
  readonly carriedOverDays!: string;

  @ApiProperty({ example: '2', description: 'Days of approved requests.' })
  readonly usedDays!: string;

  @ApiProperty({ example: '1.5', description: 'Days of pending requests.' })
  readonly pendingDays!: string;

  @ApiProperty({
    example: '13.5',
    description: 'Entitled + carried over − used − pending; below zero after a profile change.',
  })
  readonly availableDays!: string;

  @ApiProperty({
    format: 'date',
    nullable: true,
    type: String,
    description:
      'For a resigned employee: the last working day, and the days are from the full months worked.',
  })
  readonly asOf!: string | null;
}

export class LeaveBalanceQueryDto {
  @ApiPropertyOptional({ example: 2027, description: 'Default: this year.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  readonly year?: number;
}

export class LeaveBalanceParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly employeeId!: string;

  @ApiProperty({ example: 2027 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  readonly year!: number;
}

export class UpdateLeaveBalanceDto {
  @ApiProperty({
    example: '7.5',
    pattern: HALF_DAYS_PATTERN.source,
    description: 'Remaining annual leave on the go-live date, carry-over included.',
  })
  @Matches(HALF_DAYS_PATTERN)
  readonly openingDays!: string;
}

/** The dates and halves of a request; a full day is MORNING to AFTERNOON. */
export class LeavePeriodDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly leaveTypeId!: string;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly startDate!: string;

  @ApiProperty({
    enum: DayHalf,
    enumName: 'DayHalf',
    description: 'AFTERNOON: from the afternoon of the start date.',
  })
  @IsIn(Object.values(DayHalf))
  readonly startHalf!: DayHalf;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly endDate!: string;

  @ApiProperty({
    enum: DayHalf,
    enumName: 'DayHalf',
    description: 'MORNING: until the end of the morning of the end date.',
  })
  @IsIn(Object.values(DayHalf))
  readonly endHalf!: DayHalf;
}

export class CreateLeaveRequestDto extends LeavePeriodDto {
  @ApiProperty({ maxLength: 500, example: 'Việc gia đình' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  readonly reason!: string;
}

/** What a request would count, for the form, before it is sent. */
export class LeaveDayCountDto {
  @ApiProperty({ example: '1.5', description: 'Working days the request covers.' })
  readonly days!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: '3.5',
    description: 'Annual leave left after the request; null for other types.',
  })
  readonly availableAfterDays!: string | null;
}

export class LeaveRequestHistoryItemDto {
  @ApiProperty({ enum: LeaveRequestStatus, enumName: 'LeaveRequestStatus' })
  readonly status!: LeaveRequestStatus;

  @ApiProperty({ format: 'date-time' })
  readonly at!: string;

  @ApiProperty({ nullable: true, type: String, description: 'Null when the system acted.' })
  readonly byName!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Rejection reason.' })
  readonly note!: string | null;

  @ApiProperty({
    enum: LeaveCancelCause,
    enumName: 'LeaveCancelCause',
    nullable: true,
  })
  readonly cancelCause!: LeaveCancelCause | null;
}

/** The one file of a request; a new upload replaces it. */
export class LeaveAttachmentDto {
  @ApiProperty()
  readonly fileName!: string;

  @ApiProperty()
  readonly contentType!: string;

  @ApiProperty()
  readonly sizeBytes!: number;

  @ApiProperty({ format: 'date-time' })
  readonly uploadedAt!: string;
}

export class LeaveRequestDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly employeeCode!: string;

  @ApiProperty()
  readonly employeeName!: string;

  @ApiProperty({ format: 'uuid' })
  readonly leaveTypeId!: string;

  @ApiProperty({ example: 'Phép năm' })
  readonly leaveTypeName!: string;

  @ApiProperty()
  readonly paid!: boolean;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({ enum: DayHalf, enumName: 'DayHalf' })
  readonly startHalf!: DayHalf;

  @ApiProperty({ format: 'date' })
  readonly endDate!: string;

  @ApiProperty({ enum: DayHalf, enumName: 'DayHalf' })
  readonly endHalf!: DayHalf;

  @ApiProperty({
    example: '1.5',
    description: 'Working days, counted now: a public holiday added later is not counted.',
  })
  readonly days!: string;

  @ApiProperty()
  readonly reason!: string;

  @ApiProperty({ enum: LeaveRequestStatus, enumName: 'LeaveRequestStatus' })
  readonly status!: LeaveRequestStatus;

  @ApiProperty({ nullable: true, type: String })
  readonly rejectionReason!: string | null;

  @ApiProperty()
  readonly selfApproved!: boolean;

  @ApiProperty({ type: [LeaveRequestHistoryItemDto], description: 'Oldest first.' })
  readonly history!: LeaveRequestHistoryItemDto[];

  @ApiProperty({ type: LeaveAttachmentDto, nullable: true })
  readonly attachment!: LeaveAttachmentDto | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt!: string;

  @ApiProperty({ description: 'True when the logged-in HR user may approve or reject it.' })
  readonly canDecide!: boolean;

  @ApiProperty({ description: 'True when the logged-in user may cancel it.' })
  readonly canCancel!: boolean;

  @ApiProperty({ description: 'True when the requester may upload its file, or replace it.' })
  readonly canUploadAttachment!: boolean;
}

export class ListLeaveRequestsQueryDto extends DateRangeListQueryDto {
  @ApiPropertyOptional({ enum: LeaveRequestStatus, enumName: 'LeaveRequestStatus' })
  @IsOptional()
  @IsIn(Object.values(LeaveRequestStatus))
  readonly status?: LeaveRequestStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly employeeId?: string;
}

export class RejectLeaveRequestDto {
  @ApiProperty({ maxLength: 500, example: 'Trùng lịch dự án' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  readonly reason!: string;
}

export class LeaveDaysQueryDto {
  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly date!: string;
}

/** An employee's approved leave on one day, for the daily attendance list. */
export class LeaveDayDto {
  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty({ format: 'uuid' })
  readonly leaveRequestId!: string;

  @ApiProperty({ example: 'Phép năm' })
  readonly leaveTypeName!: string;

  @ApiProperty({ enum: LeaveDayPart, enumName: 'LeaveDayPart' })
  readonly part!: LeaveDayPart;
}

export class LeaveDayListDto {
  @ApiProperty({ format: 'date' })
  readonly date!: string;

  @ApiProperty({ type: [LeaveDayDto] })
  readonly items!: LeaveDayDto[];
}

export class CreateAttachmentUploadDto {
  @ApiProperty({ maxLength: 200, example: 'giay-kham-benh.pdf' })
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(ATTACHMENT_FILE_NAME)
  readonly fileName!: string;

  @ApiProperty({ enum: Object.keys(ATTACHMENT_CONTENT_TYPES), example: 'application/pdf' })
  @IsIn(Object.keys(ATTACHMENT_CONTENT_TYPES))
  readonly contentType!: AttachmentContentType;
}

/** Where the browser posts the file: a form S3 accepts for 5 minutes. */
export class AttachmentUploadDto {
  @ApiProperty({ example: 'uploads/2f1c0f8e-4a52-4d0e-9b8a-1c5f5f1a2b3c' })
  readonly uploadKey!: string;

  @ApiProperty({ format: 'uri' })
  readonly url!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    description: 'Form fields to post with the file, before it.',
  })
  readonly fields!: Record<string, string>;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt!: string;
}

export class AttachmentDownloadLinkDto {
  @ApiProperty({ format: 'uri' })
  readonly url!: string;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt!: string;
}

export class SaveAttachmentDto {
  @ApiProperty({ pattern: '^uploads/[0-9a-f-]{36}$' })
  @Matches(/^uploads\/[0-9a-f-]{36}$/)
  readonly uploadKey!: string;

  @ApiProperty({ maxLength: 200 })
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(ATTACHMENT_FILE_NAME)
  readonly fileName!: string;
}

export class LeaveRequestParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly id!: string;
}
