import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** Prisma skip and take for a list query. */
export function getPageWindow(query: ListQueryDto): { skip: number; take: number } {
  return { skip: (query.page - 1) * query.pageSize, take: query.pageSize };
}

/** Query parameters every list route takes (docs/conventions/API_DESIGN.md). */
export class ListQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly page: number = 1;

  @ApiPropertyOptional({ minimum: 1, maximum: MAX_PAGE_SIZE, default: DEFAULT_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  readonly pageSize: number = DEFAULT_PAGE_SIZE;

  @ApiPropertyOptional({ description: 'Free-text search.' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  readonly q?: string;
}

/** A list route that also filters by a date range. */
export class DateRangeListQueryDto extends ListQueryDto {
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString({ strict: true })
  readonly from?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsDateString({ strict: true })
  readonly to?: string;
}

/** One page of a list, as a service returns it. The envelope interceptor moves the paging into meta. */
export class Paged<T> {
  constructor(
    readonly items: readonly T[],
    readonly total: number,
    readonly page: number,
    readonly pageSize: number,
  ) {}

  static of<T>(items: readonly T[], total: number, query: ListQueryDto): Paged<T> {
    return new Paged(items, total, query.page, query.pageSize);
  }
}
