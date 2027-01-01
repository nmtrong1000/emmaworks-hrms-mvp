import {
  ApiProperty,
  ApiPropertyOptional,
  IntersectionType,
  PartialType,
  PickType,
} from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FilterDay, FilterValues, buildSearchQuery } from '@api/common/http/list-query';
import {
  DocumentType,
  ProfileChangeDocumentAction,
  ProfileChangeRequestStatus,
} from '@api/generated/prisma/enums';
import {
  ContractChangeInputDto,
  ProfileContractChangeDto,
} from '@api/modules/contracts/dto/contract-change.dto';
import {
  PROFILE_CHANGE_FIELDS,
  type ProfileChangeField,
} from '@api/modules/employees/helpers/personal-details';
import {
  ProposedTaxInsuranceDto,
  SaveTaxInsuranceDto,
} from '@api/modules/payroll/dto/tax-insurance.dto';
import { CreateDocumentDto } from './employee-document.dto';
import { ContractHistoryDto, CreateEmployeeDto, PersonalDetailsDto } from './employee.dto';
import { AssignShiftDto } from './shift-assignment.dto';

const SORT_FIELDS = ['employeeName', 'createdAt', 'status'] as const;
export type ProfileChangeSortField = (typeof SORT_FIELDS)[number];

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

// The web app has the same limit, in MAX_REQUEST_DOCUMENTS.
const MAX_DOCUMENTS = 100;

export class CreateProfileChangeRequestDto extends IntersectionType(
  PersonalDetailsDto,
  PartialType(
    PickType(CreateEmployeeDto, [
      'code',
      'fullName',
      'workEmail',
      'departmentId',
      'positionId',
      'startDate',
    ]),
    // Null is refused: these fields cannot be cleared.
    { skipNullProperties: false },
  ),
  ContractHistoryDto,
) {
  @ApiPropertyOptional({ type: AssignShiftDto })
  @ValidateIf((_object, value) => value !== undefined)
  @IsNotEmpty()
  @ValidateNested()
  @Type(() => AssignShiftDto)
  readonly shift?: AssignShiftDto;

  @ApiPropertyOptional({ type: [CreateDocumentDto], maxItems: MAX_DOCUMENTS })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MAX_DOCUMENTS)
  @ValidateNested({ each: true })
  @Type(() => CreateDocumentDto)
  readonly addDocuments?: CreateDocumentDto[];

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    maxItems: MAX_DOCUMENTS,
    description: 'Your own documents.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(MAX_DOCUMENTS)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  readonly deleteDocumentIds?: string[];

  @ApiPropertyOptional({
    type: ContractChangeInputDto,
    description: 'One change of your own contracts. HR and Managers only.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsNotEmpty()
  @ValidateNested()
  @Type(() => ContractChangeInputDto)
  readonly contractChange?: ContractChangeInputDto;

  @ApiPropertyOptional({
    type: SaveTaxInsuranceDto,
    description: 'Your own dependants and insurance salary. HR and Managers only.',
  })
  @ValidateIf((_object, value) => value !== undefined)
  @IsNotEmpty()
  @ValidateNested()
  @Type(() => SaveTaxInsuranceDto)
  readonly taxInsuranceChange?: SaveTaxInsuranceDto;
}

export class RejectProfileChangeRequestDto {
  @ApiProperty({ maxLength: 500, example: 'Số CCCD sai' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  readonly reason!: string;
}

export class ListProfileChangeRequestsQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @FilterValues(ProfileChangeRequestStatus, 'ProfileChangeRequestStatus')
  readonly status?: ProfileChangeRequestStatus[];

  @FilterDay()
  readonly from?: string;

  @FilterDay()
  readonly to?: string;
}

export class ProfileChangeDto {
  @ApiProperty({ enum: PROFILE_CHANGE_FIELDS, enumName: 'ProfileChangeField' })
  readonly field!: ProfileChangeField;

  @ApiProperty({
    nullable: true,
    type: String,
    description:
      'The value on the profile now, by name for a department, position or shift; null when the request is no longer pending.',
  })
  readonly currentValue!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Null clears the value.' })
  readonly proposedValue!: string | null;
}

export class ProfileChangeDocumentDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ enum: ProfileChangeDocumentAction, enumName: 'ProfileChangeDocumentAction' })
  readonly action!: ProfileChangeDocumentAction;

  @ApiProperty({ enum: DocumentType, enumName: 'DocumentType' })
  readonly type!: DocumentType;

  @ApiProperty()
  readonly fileName!: string;

  @ApiProperty()
  readonly sizeBytes!: number;
}

export class ProfileChangeRequestDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty()
  readonly employeeCode!: string;

  @ApiProperty()
  readonly employeeName!: string;

  @ApiProperty({ enum: ProfileChangeRequestStatus, enumName: 'ProfileChangeRequestStatus' })
  readonly status!: ProfileChangeRequestStatus;

  @ApiProperty({ type: [ProfileChangeDto] })
  readonly changes!: ProfileChangeDto[];

  @ApiProperty({ type: [ProfileChangeDocumentDto] })
  readonly documents!: ProfileChangeDocumentDto[];

  @ApiProperty({ type: ProfileContractChangeDto, nullable: true })
  readonly contractChange!: ProfileContractChangeDto | null;

  @ApiProperty({ type: ProposedTaxInsuranceDto, nullable: true })
  readonly taxInsuranceChange!: ProposedTaxInsuranceDto | null;

  @ApiProperty({ nullable: true, type: String })
  readonly rejectionReason!: string | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt!: string;

  @ApiProperty({ format: 'date-time', nullable: true, type: String })
  readonly decidedAt!: string | null;

  @ApiProperty({ description: 'A Manager approved their own request.' })
  readonly selfApproved!: boolean;

  @ApiProperty({
    description: 'True when the logged-in user may approve or reject it now.',
  })
  readonly canDecide!: boolean;
}

export class ProfileChangeResultDto {
  @ApiProperty({
    type: ProfileChangeRequestDto,
    nullable: true,
    description: 'Null when every change was saved at once.',
  })
  readonly request!: ProfileChangeRequestDto | null;
}
