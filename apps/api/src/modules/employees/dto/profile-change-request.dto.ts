import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ListQueryDto } from '@api/common/http/paged';
import { ProfileChangeRequestStatus } from '@api/generated/prisma/enums';
import {
  PERSONAL_FIELDS,
  type PersonalField,
} from '@api/modules/employees/helpers/personal-details';
import { PersonalDetailsDto } from './employee.dto';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** The fields to change and their new values; at least one must differ from the profile. */
export class CreateProfileChangeRequestDto extends PersonalDetailsDto {}

export class RejectProfileChangeRequestDto {
  @ApiProperty({ maxLength: 500, example: 'Số CCCD sai' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  readonly reason!: string;
}

export class ListProfileChangeRequestsQueryDto extends ListQueryDto {
  @ApiPropertyOptional({
    enum: ProfileChangeRequestStatus,
    enumName: 'ProfileChangeRequestStatus',
  })
  @IsOptional()
  @IsIn(Object.values(ProfileChangeRequestStatus))
  readonly status?: ProfileChangeRequestStatus;
}

export class ProfileChangeDto {
  @ApiProperty({ enum: PERSONAL_FIELDS, enumName: 'PersonalField' })
  readonly field!: PersonalField;

  @ApiProperty({
    nullable: true,
    type: String,
    description: 'The value on the profile now; null when the request is no longer pending.',
  })
  readonly currentValue!: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Null clears the value.' })
  readonly proposedValue!: string | null;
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

  @ApiProperty({ nullable: true, type: String })
  readonly rejectionReason!: string | null;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt!: string;

  @ApiProperty({ format: 'date-time', nullable: true, type: String })
  readonly decidedAt!: string | null;

  @ApiProperty({ description: 'The only active HR user approved their own request (BRD 3).' })
  readonly selfApproved!: boolean;

  @ApiProperty({
    description: 'True when the logged-in HR user may approve or reject it now (BRD 3).',
  })
  readonly canDecide!: boolean;
}
