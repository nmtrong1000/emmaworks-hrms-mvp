import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';
import { FilterFlag, buildSearchQuery } from '@api/common/http/list-query';

const AMOUNT = /^[1-9][0-9]{0,11}$/;

const SORT_FIELDS = ['name', 'active'] as const;
export type AllowanceTypeSortField = (typeof SORT_FIELDS)[number];

export class ListAllowanceTypesQueryDto extends buildSearchQuery(SORT_FIELDS) {
  @FilterFlag()
  readonly active?: boolean;
}

export class SaveAllowanceTypeDto {
  @ApiProperty({ maxLength: 100, example: 'Ăn trưa' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  readonly name!: string;

  @ApiProperty({ description: 'False: tax-free, up to `taxFreeLimit`.' })
  @IsBoolean()
  readonly taxable!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    pattern: AMOUNT.source,
    example: '730000',
    description: 'VND per month; null is no limit, and always null when taxable.',
  })
  @ValidateIf((_object, value) => value !== null)
  @Matches(AMOUNT)
  readonly taxFreeLimit!: string | null;

  @ApiProperty({ description: 'Counts towards the insurance salary.' })
  @IsBoolean()
  readonly inInsuranceSalary!: boolean;
}

export class AllowanceTypeDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty()
  readonly name!: string;

  @ApiProperty({ description: 'False: it stays on old contracts and is not offered on new ones.' })
  readonly active!: boolean;

  @ApiProperty()
  readonly taxable!: boolean;

  @ApiProperty({ type: String, nullable: true, description: 'VND per month.' })
  readonly taxFreeLimit!: string | null;

  @ApiProperty()
  readonly inInsuranceSalary!: boolean;
}
