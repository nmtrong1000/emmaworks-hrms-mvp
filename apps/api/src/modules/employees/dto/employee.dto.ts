import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  OmitType,
  PartialType,
} from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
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
} from 'class-validator';
import { ROLES, type Role, type StaffRole } from '@api/common/auth/role';
import { FilterFlag, FilterIds, FilterValues, buildSearchQuery } from '@api/common/http/list-query';
import {
  AccountStatus,
  ContractType,
  EmployeeStatus,
  Gender,
  Language,
} from '@api/generated/prisma/enums';
import { NATIONAL_ID_PATTERN } from '@api/modules/employees/helpers/national-id';

const SORT_FIELDS = [
  'fullName',
  'code',
  'workEmail',
  'departmentName',
  'positionName',
  'status',
  'accountStatus',
] as const;
export type EmployeeSortField = (typeof SORT_FIELDS)[number];

export const AccountFilter = { ...AccountStatus, NONE: 'NONE' } as const;
export type AccountFilter = (typeof AccountFilter)[keyof typeof AccountFilter];

const MAX_PRIOR_DEFINITE_TERMS = 10;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

export class EmployeeAccountDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ enum: ROLES, enumName: 'Role' })
  readonly role!: Role;

  @ApiProperty({ enum: AccountStatus, enumName: 'AccountStatus' })
  readonly status!: AccountStatus;
}

export class EmployeeListItemDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty({ format: 'email' })
  readonly workEmail!: string;

  @ApiProperty({ type: EmployeeAccountDto, nullable: true })
  readonly account!: EmployeeAccountDto | null;

  @ApiProperty({ nullable: true, type: String, description: 'Null for Admin.' })
  readonly code!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Null for Admin.' })
  readonly departmentName!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Null for Admin.' })
  readonly positionName!: string | null;

  @ApiProperty({
    enum: EmployeeStatus,
    enumName: 'EmployeeStatus',
    nullable: true,
    description: 'Null for Admin.',
  })
  readonly status!: EmployeeStatus | null;
}

export class EmployeeDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty()
  readonly code!: string;

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty({ format: 'email' })
  readonly workEmail!: string;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  readonly dateOfBirth!: string | null;

  @ApiProperty({
    enum: Gender,
    enumName: 'Gender',
    nullable: true,
    description: 'Null only on profiles made before it was required.',
  })
  readonly gender!: Gender | null;

  @ApiProperty({ nullable: true, type: String })
  readonly phone!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly address!: string | null;

  @ApiProperty({ format: 'uuid' })
  readonly departmentId!: string;

  @ApiProperty()
  readonly departmentName!: string;

  @ApiProperty({ format: 'uuid' })
  readonly positionId!: string;

  @ApiProperty()
  readonly positionName!: string;

  @ApiProperty({ format: 'date' })
  readonly startDate!: string;

  @ApiProperty({
    format: 'date',
    nullable: true,
    type: String,
    description: 'Start of the first contract that is not probation; null until one has started.',
  })
  readonly officialStartDate!: string | null;

  @ApiProperty({
    enum: ContractType,
    enumName: 'ContractType',
    nullable: true,
    description: 'From the contracts. Null: the employee has no contract yet.',
  })
  readonly contractType!: ContractType | null;

  @ApiProperty({
    description: 'Definite-term contracts signed before the first one entered here.',
  })
  readonly priorDefiniteTerms!: number;

  @ApiProperty({
    description:
      'True for an employee of before the contracts, until the contract in effect is entered.',
  })
  readonly needsFirstContract!: boolean;

  @ApiProperty({ enum: EmployeeStatus, enumName: 'EmployeeStatus' })
  readonly status!: EmployeeStatus;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  readonly lastWorkingDay!: string | null;

  @ApiProperty({
    nullable: true,
    type: String,
    description: '12 digits. HR and the employee only.',
  })
  readonly nationalIdNumber!: string | null;

  @ApiProperty({ format: 'date', nullable: true, type: String })
  readonly nationalIdIssueDate!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly nationalIdIssuePlace!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly bankName!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'HR and the employee only.' })
  readonly bankAccountNumber!: string | null;

  @ApiProperty({ nullable: true, type: String })
  readonly bankAccountHolder!: string | null;

  @ApiProperty({ type: EmployeeAccountDto, nullable: true })
  readonly account!: EmployeeAccountDto | null;

  @ApiProperty({
    description: 'True for the logged-in user, who changes it only through a request.',
  })
  readonly isOwnProfile!: boolean;

  @ApiProperty({
    description:
      'True when the logged-in user may change the profile, shift, documents, attendance and opening leave balance directly.',
  })
  readonly canEdit!: boolean;

  @ApiProperty({ description: 'True when the logged-in user may set the employee to resigned.' })
  readonly canResign!: boolean;

  @ApiProperty({
    description:
      'True when the logged-in user may send the invitation again: the employee has not set their own password.',
  })
  readonly canResendInvitation!: boolean;
}

export class ListEmployeesQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @FilterValues(EmployeeStatus, 'EmployeeStatus')
  readonly status?: EmployeeStatus[];

  @FilterIds()
  readonly departmentId?: string[];

  @FilterIds()
  readonly positionId?: string[];

  @FilterValues(AccountFilter, 'AccountFilter')
  readonly accountStatus?: AccountFilter[];

  @FilterFlag()
  readonly hasAccount?: boolean;
}

export class PersonalDetailsDto {
  @ApiPropertyOptional({ format: 'date', nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsDateString({ strict: true })
  readonly dateOfBirth?: string | null;

  @ApiPropertyOptional({ enum: Gender, enumName: 'Gender', description: 'Cannot be cleared.' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(Object.values(Gender))
  readonly gender?: Gender;

  @ApiPropertyOptional({ maxLength: 20, nullable: true, type: String, example: '0901234567' })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @Matches(/^\+?[0-9 ]{8,20}$/)
  readonly phone?: string | null;

  @ApiPropertyOptional({ maxLength: 255, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @IsString()
  @MaxLength(255)
  readonly address?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    pattern: '^[0-9]{12}$',
    example: '001095012345',
    description: 'National ID (CCCD) number; must fit the date of birth and gender.',
  })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @Matches(NATIONAL_ID_PATTERN)
  readonly nationalIdNumber?: string | null;

  @ApiPropertyOptional({ format: 'date', nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsDateString({ strict: true })
  readonly nationalIdIssueDate?: string | null;

  @ApiPropertyOptional({ maxLength: 255, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  readonly nationalIdIssuePlace?: string | null;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, type: String, example: 'Vietcombank' })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly bankName?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    pattern: '^[0-9]{6,20}$',
    example: '0123456789',
  })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @Matches(/^[0-9]{6,20}$/)
  readonly bankAccountNumber?: string | null;

  @ApiPropertyOptional({ maxLength: 100, nullable: true, type: String })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly bankAccountHolder?: string | null;
}

export class CreateEmployeeDto extends OmitType(PersonalDetailsDto, ['gender']) {
  @ApiProperty({ enum: Gender, enumName: 'Gender', description: 'As on the national ID.' })
  @IsIn(Object.values(Gender))
  readonly gender!: Gender;

  @ApiProperty({ maxLength: 20, example: 'NV001' })
  @Transform(trim)
  @IsString()
  @Matches(/^[A-Za-z0-9_-]{1,20}$/)
  readonly code!: string;

  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly fullName!: string;

  @ApiProperty({ format: 'email' })
  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  readonly workEmail!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly departmentId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  readonly positionId!: string;

  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly startDate!: string;

  @ApiProperty({ format: 'uuid', description: 'The shift from the start date.' })
  @IsUUID()
  readonly shiftId!: string;
}

/** What an employee of before the contracts brings along; entered until their first contract is. */
export class ContractHistoryDto {
  @ApiPropertyOptional({
    format: 'date',
    nullable: true,
    type: String,
    description:
      'Start of the first contract that was not probation, on or after the start date. Only while `needsFirstContract` is true.',
  })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsDateString({ strict: true })
  readonly officialStartDate?: string | null;

  @ApiPropertyOptional({
    minimum: 0,
    maximum: MAX_PRIOR_DEFINITE_TERMS,
    description:
      'Definite-term contracts signed before the one in effect. Only while `needsFirstContract` is true.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsInt()
  @Min(0)
  @Max(MAX_PRIOR_DEFINITE_TERMS)
  readonly priorDefiniteTerms?: number;
}

/** A shift changes through the shift assignment routes, not here. */
export class UpdateEmployeeDto extends IntersectionType(
  PartialType(OmitType(CreateEmployeeDto, ['shiftId', 'gender'])),
  ContractHistoryDto,
) {
  @ApiPropertyOptional({ enum: Gender, enumName: 'Gender', description: 'Cannot be cleared.' })
  @ValidateIf((_object, value) => value !== undefined)
  @IsIn(Object.values(Gender))
  readonly gender?: Gender;
}

export class ResignEmployeeDto {
  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true })
  readonly lastWorkingDay!: string;
}

export class InviteEmployeeDto {
  @ApiProperty({ enum: [ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE], enumName: 'StaffRole' })
  @IsIn([ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE])
  readonly role!: StaffRole;

  @ApiProperty({ enum: Language, enumName: 'Language' })
  @IsIn(Object.values(Language))
  readonly language!: Language;
}
