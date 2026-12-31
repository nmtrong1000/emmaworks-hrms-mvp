import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { FilterFlag, buildSearchQuery } from '@api/common/http/list-query';
import { Gender } from '@api/generated/prisma/enums';
import { HALF_DAYS_PATTERN } from '@api/modules/leave/helpers/leave-days';

const COLOR_PATTERN = /^#[0-9a-f]{6}$/;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class YearlyLeaveRuleDto {
  @ApiProperty({
    enum: Gender,
    enumName: 'Gender',
    nullable: true,
    description: 'Null: everyone. A rule for one gender wins over one for everyone.',
  })
  @ValidateIf((_object, value) => value !== null)
  @IsEnum(Gender)
  readonly gender!: Gender | null;

  @ApiProperty({
    minimum: 1,
    maximum: 50,
    example: 1,
    description: 'Full years of service on 1 January; the highest step reached applies.',
  })
  @IsInt()
  @Min(1)
  @Max(50)
  readonly minServiceYears!: number;

  @ApiProperty({ pattern: HALF_DAYS_PATTERN.source, example: '14' })
  @Matches(HALF_DAYS_PATTERN)
  readonly yearlyDays!: string;
}

/** How annual leave is earned. A change applies to entitlements calculated afterwards. */
export class BalanceRuleDto {
  @ApiProperty({
    pattern: HALF_DAYS_PATTERN.source,
    example: '1',
    description: 'Days per full month worked, under 1 year of service.',
  })
  @Matches(HALF_DAYS_PATTERN)
  readonly daysPerMonth!: string;

  @ApiProperty({
    pattern: HALF_DAYS_PATTERN.source,
    example: '6',
    description: 'Most unused days carried into the next year.',
  })
  @Matches(HALF_DAYS_PATTERN)
  readonly carryOverCap!: string;

  @ApiProperty({
    type: [YearlyLeaveRuleDto],
    description: 'Each gender needs a step from 1 year of service.',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => YearlyLeaveRuleDto)
  readonly yearlyRules!: readonly YearlyLeaveRuleDto[];
}

export class LeaveTypeDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    example: 'ANNUAL',
    description: 'Set for the types every company has; null for types Admin adds.',
  })
  readonly code!: string | null;

  @ApiProperty({ example: 'Phép năm' })
  readonly name!: string;

  @ApiProperty({ nullable: true, type: String, example: '3', description: 'Null: no limit.' })
  readonly maxDaysPerRequest!: string | null;

  @ApiProperty()
  readonly paid!: boolean;

  @ApiProperty()
  readonly attachmentsAllowed!: boolean;

  @ApiProperty()
  readonly active!: boolean;

  @ApiProperty()
  readonly sortOrder!: number;

  @ApiProperty({ example: '#c25700' })
  readonly color!: string;

  @ApiProperty({ description: 'True when a request of this type needs a reason.' })
  readonly reasonRequired!: boolean;

  @ApiProperty({
    type: BalanceRuleDto,
    nullable: true,
    description:
      'Set for annual leave only: the type with a balance, which cannot be deactivated. Null: no balance.',
  })
  readonly balanceRule!: BalanceRuleDto | null;
}

const SORT_FIELDS = ['name', 'maxDaysPerRequest', 'paid', 'attachmentsAllowed', 'active'] as const;
export type LeaveTypeSortField = (typeof SORT_FIELDS)[number];

export class ListLeaveTypesQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @FilterFlag()
  readonly paid?: boolean;

  @FilterFlag()
  readonly attachmentsAllowed?: boolean;

  @FilterFlag()
  readonly active?: boolean;
}

export class CreateLeaveTypeDto {
  @ApiProperty({ maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly name!: string;

  @ApiProperty({
    nullable: true,
    type: String,
    pattern: HALF_DAYS_PATTERN.source,
    description: 'Half-day steps, more than 0; null: no limit. Always null for annual leave.',
  })
  @ValidateIf((_object, value) => value !== null)
  @Matches(HALF_DAYS_PATTERN)
  readonly maxDaysPerRequest!: string | null;

  @ApiProperty()
  @IsBoolean()
  readonly paid!: boolean;

  @ApiProperty()
  @IsBoolean()
  readonly attachmentsAllowed!: boolean;

  @ApiPropertyOptional({ minimum: 0, maximum: 999, description: 'Default: 0.' })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(999)
  readonly sortOrder?: number;

  @ApiPropertyOptional({
    example: '#c25700',
    pattern: COLOR_PATTERN.source,
    description: 'Default: #5f6368.',
  })
  @IsOptional()
  @Matches(COLOR_PATTERN)
  readonly color?: string;
}

export class UpdateLeaveTypeDto extends PartialType(CreateLeaveTypeDto) {
  @ApiPropertyOptional({
    type: BalanceRuleDto,
    description: 'Only for the type that has a balance rule; replaces the whole rule.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => BalanceRuleDto)
  readonly balanceRule?: BalanceRuleDto;
}
