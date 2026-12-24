import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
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
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FilterValues, buildSearchQuery, buildSortedQuery } from '@api/common/http/list-query';
import { ContractException, ContractType } from '@api/generated/prisma/enums';

export const ProbationJobGroup = {
  ENTERPRISE_MANAGER: 'ENTERPRISE_MANAGER',
  COLLEGE_LEVEL: 'COLLEGE_LEVEL',
  INTERMEDIATE_LEVEL: 'INTERMEDIATE_LEVEL',
  OTHER: 'OTHER',
} as const;
export type ProbationJobGroup = (typeof ProbationJobGroup)[keyof typeof ProbationJobGroup];

export const ContractStatus = {
  UPCOMING: 'UPCOMING',
  IN_EFFECT: 'IN_EFFECT',
  ENDED: 'ENDED',
} as const;
export type ContractStatus = (typeof ContractStatus)[keyof typeof ContractStatus];

export const SIGNED_COPY_CONTENT_TYPES = {
  'application/pdf': ['pdf'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type SignedCopyContentType = keyof typeof SIGNED_COPY_CONTENT_TYPES;

export const SIGNED_COPY_MAX_BYTES = 10 * 1024 * 1024;

const SORT_FIELDS = ['startDate', 'number', 'type'] as const;
export type ContractSortField = (typeof SORT_FIELDS)[number];

const AMOUNT = /^[1-9][0-9]{0,11}$/;
const SIGNED_COPY_FILE_NAME = /^[^\\/\p{Cc}]+\.(pdf|jpg|jpeg|png)$/iu;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const isGiven = (_object: unknown, value: unknown) => value !== null;

export class ListOwnContractsQueryDto extends buildSortedQuery(SORT_FIELDS) {
  @FilterValues(ContractType, 'ContractType')
  readonly type?: ContractType[];
}

export class ListContractsQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly employeeId?: string;

  @FilterValues(ContractType, 'ContractType')
  readonly type?: ContractType[];

  @FilterValues(ContractStatus, 'ContractStatus')
  readonly status?: ContractStatus[];
}

const EMPLOYEE_SORT_FIELDS = ['fullName', 'endDate'] as const;
export type ContractEmployeeSortField = (typeof EMPLOYEE_SORT_FIELDS)[number];

export class ListContractEmployeesQueryDto extends buildSearchQuery(EMPLOYEE_SORT_FIELDS) {}

export class NextContractNumberQueryDto {
  @ApiProperty({ minimum: 2000, maximum: 2100, example: 2027 })
  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  readonly year!: number;
}

export class NextContractNumberDto {
  @ApiProperty({ example: '012/2027/HĐLĐ' })
  readonly number!: string;
}

export class SaveContractAllowanceDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly allowanceTypeId!: string;

  @ApiProperty({ pattern: AMOUNT.source, example: '730000', description: 'VND per month.' })
  @Matches(AMOUNT)
  readonly amount!: string;
}

export class SaveContractTermsDto {
  @ApiProperty({ maxLength: 200, example: 'Nhân viên kinh doanh' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  readonly jobTitle!: string;

  @ApiProperty({ pattern: AMOUNT.source, example: '12000000', description: 'VND per month.' })
  @Matches(AMOUNT)
  readonly salary!: string;

  @ApiProperty({ type: [SaveContractAllowanceDto] })
  @IsArray()
  @ArrayUnique((allowance: SaveContractAllowanceDto) => allowance.allowanceTypeId)
  @ValidateNested({ each: true })
  @Type(() => SaveContractAllowanceDto)
  readonly allowances!: SaveContractAllowanceDto[];
}

export class ContractFormDto extends SaveContractTermsDto {
  @ApiProperty({ maxLength: 50, example: '012/2027/HĐLĐ' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  readonly number!: string;

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  @IsIn(Object.values(ContractType))
  readonly type!: ContractType;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly startDate!: string;

  @ApiProperty({
    format: 'date',
    nullable: true,
    type: String,
    description: 'The last day, included. Null for indefinite term and only then.',
  })
  @ValidateIf(isGiven)
  @IsDateString({ strict: true })
  readonly endDate!: string | null;

  @ApiProperty({
    enum: ProbationJobGroup,
    enumName: 'ProbationJobGroup',
    nullable: true,
    description:
      'For probation only. It sets the longest probation and is not saved, so an edit of the dates needs it again.',
  })
  @ValidateIf(isGiven)
  @IsIn(Object.values(ProbationJobGroup))
  readonly probationJobGroup!: ProbationJobGroup | null;

  @ApiProperty({
    enum: ContractException,
    enumName: 'ContractException',
    nullable: true,
    description: 'For definite term only: why its legal limits do not apply.',
  })
  @ValidateIf(isGiven)
  @IsIn(Object.values(ContractException))
  readonly legalException!: ContractException | null;
}

export class CreateContractDto extends ContractFormDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly employeeId!: string;
}

export class UpdateContractDto extends PartialType(ContractFormDto, {
  // Null is refused where the contract always has a value.
  skipNullProperties: false,
}) {}

export class SaveAppendixDto extends SaveContractTermsDto {
  @ApiProperty({ format: 'date', description: 'A day of the contract after its first.' })
  @IsDateString({ strict: true })
  readonly effectiveFrom!: string;

  @ApiProperty({ maxLength: 2000, nullable: true, type: String })
  @ValidateIf(isGiven)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  readonly otherTerms!: string | null;
}

export class CreateSignedCopyUploadDto {
  @ApiProperty({ maxLength: 200, example: 'hop-dong-NV001.pdf' })
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(SIGNED_COPY_FILE_NAME)
  readonly fileName!: string;

  @ApiProperty({ enum: Object.keys(SIGNED_COPY_CONTENT_TYPES), example: 'application/pdf' })
  @IsIn(Object.keys(SIGNED_COPY_CONTENT_TYPES))
  readonly contentType!: SignedCopyContentType;
}

export class SignedCopyUploadDto {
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

export class AttachSignedCopyDto extends OmitType(CreateSignedCopyUploadDto, ['contentType']) {
  @ApiProperty({ pattern: '^uploads/[0-9a-f-]{36}$' })
  @Matches(/^uploads\/[0-9a-f-]{36}$/)
  readonly uploadKey!: string;
}

export class SignedCopyDownloadLinkDto {
  @ApiProperty({ format: 'uri' })
  readonly url!: string;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt!: string;
}

export class ContractAllowanceDto {
  @ApiProperty({ format: 'uuid' })
  readonly allowanceTypeId!: string;

  @ApiProperty()
  readonly allowanceTypeName!: string;

  @ApiProperty({ example: '730000' })
  readonly amount!: string;
}

export class ContractTermsDto {
  @ApiProperty()
  readonly jobTitle!: string;

  @ApiProperty({ example: '12000000' })
  readonly salary!: string;

  @ApiProperty({ type: [ContractAllowanceDto] })
  readonly allowances!: ContractAllowanceDto[];
}

export class ContractSignedCopyDto {
  @ApiProperty()
  readonly fileName!: string;

  @ApiProperty()
  readonly sizeBytes!: number;

  @ApiProperty({ format: 'date-time' })
  readonly uploadedAt!: string;
}

export class ContractAppendixDto extends ContractTermsDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'date' })
  readonly effectiveFrom!: string;

  @ApiProperty({ nullable: true, type: String })
  readonly otherTerms!: string | null;

  @ApiProperty({ type: ContractSignedCopyDto, nullable: true, description: 'Null: not signed.' })
  readonly signedCopy!: ContractSignedCopyDto | null;
}

export class LatestContractDto {
  @ApiProperty()
  readonly number!: string;

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  readonly type!: ContractType;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  readonly effectiveEndDate!: string | null;

  @ApiProperty({ enum: ContractStatus, enumName: 'ContractStatus' })
  readonly status!: ContractStatus;
}

export class ContractEmployeeDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty()
  readonly code!: string;

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty()
  readonly departmentName!: string;

  @ApiProperty()
  readonly positionName!: string;

  @ApiProperty({ description: 'True for the logged-in user, whose contract is a request.' })
  readonly isOwn!: boolean;

  @ApiProperty({ type: LatestContractDto, nullable: true })
  readonly latestContract!: LatestContractDto | null;
}

/** Without the amounts, which only the contract itself shows. */
export class ContractListItemDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly employeeCode!: string;

  @ApiProperty()
  readonly employeeName!: string;

  @ApiProperty()
  readonly number!: string;

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  readonly type!: ContractType;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  readonly effectiveEndDate!: string | null;

  @ApiProperty({ enum: ContractStatus, enumName: 'ContractStatus' })
  readonly status!: ContractStatus;

  @ApiProperty()
  readonly isSigned!: boolean;
}

export class ContractDto extends ContractTermsDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly employeeCode!: string;

  @ApiProperty()
  readonly employeeName!: string;

  @ApiProperty()
  readonly number!: string;

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  readonly type!: ContractType;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({ format: 'date', nullable: true, type: String, description: 'As signed.' })
  readonly endDate!: string | null;

  @ApiProperty({
    format: 'date',
    nullable: true,
    type: String,
    description: 'The last day in fact, which a newer contract or a resignation may bring forward.',
  })
  readonly effectiveEndDate!: string | null;

  @ApiProperty({ enum: ContractException, enumName: 'ContractException', nullable: true })
  readonly legalException!: ContractException | null;

  @ApiProperty({ enum: ContractStatus, enumName: 'ContractStatus' })
  readonly status!: ContractStatus;

  @ApiProperty({
    type: ContractTermsDto,
    description: 'The terms of today, appendices included; the last ones when it has ended.',
  })
  readonly currentTerms!: ContractTermsDto;

  @ApiProperty({ type: ContractSignedCopyDto, nullable: true, description: 'Null: not signed.' })
  readonly signedCopy!: ContractSignedCopyDto | null;

  @ApiProperty({ type: [ContractAppendixDto], description: 'Newest first.' })
  readonly appendices!: ContractAppendixDto[];

  @ApiProperty({
    description: 'True when the logged-in user may change the contracts of this person directly.',
  })
  readonly canEdit!: boolean;

  @ApiProperty({ description: 'True on a contract of the logged-in user.' })
  readonly isOwn!: boolean;
}
