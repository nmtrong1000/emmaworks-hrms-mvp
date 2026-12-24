import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { FilterFlag, buildSearchQuery } from '@api/common/http/list-query';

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
}

export class AllowanceTypeDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty()
  readonly name!: string;

  @ApiProperty({ description: 'False: it stays on old contracts and is not offered on new ones.' })
  readonly active!: boolean;
}
