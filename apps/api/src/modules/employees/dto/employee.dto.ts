import { ApiProperty, ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { Role, STAFF_ROLES, type StaffRole } from '@api/common/auth/role';
import { ListQueryDto } from '@api/common/http/paged';
import {
  AccountStatus,
  ContractType,
  EmployeeStatus,
  Gender,
  Language,
} from '@api/generated/prisma/enums';
import { NATIONAL_ID_PATTERN } from '@api/modules/employees/helpers/national-id';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;

/** The account linked to a profile, as Administration reports it. */
export class EmployeeAccountDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ enum: Role, enumName: 'Role' })
  readonly role!: Role;

  @ApiProperty({ enum: AccountStatus, enumName: 'AccountStatus' })
  readonly status!: AccountStatus;
}

/** A row of the employee list. Admin gets only id, name, work email and account. */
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
    description: 'Start of the official contract; null while on probation or not yet entered.',
  })
  readonly officialStartDate!: string | null;

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  readonly contractType!: ContractType;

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

  @ApiProperty({ description: 'True for the logged-in HR user, who cannot edit it.' })
  readonly isOwnProfile!: boolean;

  @ApiProperty({
    description:
      'True when the logged-in HR user may change the shift: the employee has not resigned, and it is not their own profile unless they are the only active HR user.',
  })
  readonly canChangeShift!: boolean;
}

export class ListEmployeesQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ enum: EmployeeStatus, enumName: 'EmployeeStatus' })
  @IsOptional()
  @IsIn(Object.values(EmployeeStatus))
  readonly status?: EmployeeStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  readonly departmentId?: string;

  @ApiPropertyOptional({ description: 'true: only profiles with an account; false: without.' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  )
  @IsIn([true, false])
  readonly hasAccount?: boolean;
}

/**
 * The fields an employee may ask to change; HR sets them on the profile too. Null
 * clears a value; a field left out stays as it is.
 */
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

  @ApiProperty({ enum: ContractType, enumName: 'ContractType' })
  @IsIn(Object.values(ContractType))
  readonly contractType!: ContractType;

  @ApiPropertyOptional({
    format: 'date',
    nullable: true,
    type: String,
    description:
      'Start of the official contract, on or after the start date. Null on probation; left out, the start date for an employee hired without probation.',
  })
  @IsOptional()
  @ValidateIf((_object, value) => value !== null)
  @IsDateString({ strict: true })
  readonly officialStartDate?: string | null;

  @ApiProperty({ format: 'uuid', description: 'The shift from the start date.' })
  @IsUUID()
  readonly shiftId!: string;
}

/**
 * A shift changes from a date through the shift assignment routes, not here. Ending probation
 * needs the official start date.
 */
export class UpdateEmployeeDto extends PartialType(
  OmitType(CreateEmployeeDto, ['shiftId', 'gender']),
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

/** Invites the employee with an HR or Employee account. */
export class InviteEmployeeDto {
  @ApiProperty({ enum: STAFF_ROLES, enumName: 'StaffRole' })
  @IsIn(STAFF_ROLES)
  readonly role!: StaffRole;

  @ApiProperty({ enum: Language, enumName: 'Language' })
  @IsIn(Object.values(Language))
  readonly language!: Language;
}

/** The logged-in user's own profile. */
export class OwnProfileDto extends EmployeeDto {
  @ApiProperty({
    description:
      'True when the user uploads and deletes their own documents: the only active HR user.',
  })
  readonly canManageDocuments!: boolean;
}
