import { applyDecorators } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsDateString,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ListQueryDto } from './paged';

export type SortDirection = 'asc' | 'desc';
export type SortValue<F extends string> = F | `-${F}`;
export type SortColumns<F extends string, O> = Readonly<Record<F, (direction: SortDirection) => O>>;
export type SortReaders<F extends string, T> = Readonly<
  Record<F, (item: T) => string | number | boolean | null>
>;

/** The search fields of a list whose rows belong to an employee. */
export const PERSON_SEARCH_FIELDS = ['employeeName', 'employeeCode'] as const;
export type PersonSearchField = (typeof PERSON_SEARCH_FIELDS)[number];

const MAX_FILTER_VALUES = 100;
const collator = new Intl.Collator('vi');

function toDescending<F extends string>(field: F): `-${F}` {
  return `-${field}`;
}

function isFieldOf<F extends string>(
  fields: Readonly<Record<F, unknown>>,
  name: string,
): name is F {
  return Object.hasOwn(fields, name);
}

function readSort<F extends string>(
  sort: SortValue<F>,
  fields: Readonly<Record<F, unknown>>,
): { readonly field: F; readonly direction: SortDirection } {
  const name = sort.startsWith('-') ? sort.slice(1) : sort;
  if (!isFieldOf(fields, name)) {
    throw new Error(`No sort field ${name}`);
  }
  return { field: name, direction: sort.startsWith('-') ? 'desc' : 'asc' };
}

function compareValues(a: string | number | boolean, b: string | number | boolean): number {
  return typeof a === 'string' && typeof b === 'string'
    ? collator.compare(a, b)
    : Number(a) - Number(b);
}

/** Rows with the same value keep the default order, which ends in a unique column. */
export function buildOrderBy<F extends string, O>(
  sort: SortValue<F> | undefined,
  columns: SortColumns<F, O>,
  defaultOrder: readonly O[],
): O[] {
  if (sort === undefined) {
    return [...defaultOrder];
  }
  const { field, direction } = readSort(sort, columns);
  return [columns[field](direction), ...defaultOrder];
}

/** Rows without a value come last in both directions. */
export function sortItems<F extends string, T>(
  items: readonly T[],
  sort: SortValue<F> | undefined,
  readers: SortReaders<F, T>,
): T[] {
  if (sort === undefined) {
    return [...items];
  }
  const { field, direction } = readSort(sort, readers);
  const read = readers[field];
  const sign = direction === 'asc' ? 1 : -1;
  return [...items].sort((first, second) => {
    const a = read(first);
    const b = read(second);
    if (a === null || b === null) {
      return Number(a === null) - Number(b === null);
    }
    return sign * compareValues(a, b);
  });
}

export function getSearchFields<S extends string>(
  query: { readonly searchField?: S },
  fields: readonly S[],
): readonly S[] {
  return query.searchField === undefined ? fields : [query.searchField];
}

export function buildSortedQuery<const F extends string>(sortFields: readonly F[]) {
  const values = sortFields.flatMap((field) => [field, toDescending(field)]);
  class SortedQueryDto extends ListQueryDto {
    @ApiPropertyOptional({ enum: values, description: 'A field, `-` first for descending.' })
    @IsOptional()
    @IsIn(values)
    readonly sort?: SortValue<F>;
  }
  return SortedQueryDto;
}

export function buildSearchQuery<const F extends string, const S extends string>(
  sortFields: readonly F[],
  searchFields: readonly S[],
) {
  class SearchQueryDto extends buildSortedQuery(sortFields) {
    @ApiPropertyOptional({ description: 'Text to search for, with or without accents.' })
    @IsOptional()
    @IsString()
    @MaxLength(100)
    readonly q?: string;

    @ApiPropertyOptional({
      enum: searchFields,
      description: 'The only field to search in; without it, all of them.',
    })
    @IsOptional()
    @IsIn(searchFields)
    readonly searchField?: S;
  }
  return SearchQueryDto;
}

const toList = Transform(({ value }: { value: unknown }) =>
  value === undefined || Array.isArray(value) ? value : [value],
);

export function FilterValues(
  values: Readonly<Record<string, string>>,
  enumName: string,
): PropertyDecorator {
  const allowed = Object.values(values);
  return applyDecorators(
    ApiPropertyOptional({ enum: allowed, enumName, isArray: true }),
    IsOptional(),
    toList,
    ArrayMaxSize(MAX_FILTER_VALUES),
    IsIn(allowed, { each: true }),
  );
}

export function FilterIds(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ type: String, format: 'uuid', isArray: true }),
    IsOptional(),
    toList,
    ArrayMaxSize(MAX_FILTER_VALUES),
    IsUUID(undefined, { each: true }),
  );
}

export function FilterFlag(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ type: Boolean }),
    IsOptional(),
    Transform(({ value }: { value: unknown }) =>
      value === 'true' ? true : value === 'false' ? false : value,
    ),
    IsBoolean(),
  );
}

export function FilterDay(): PropertyDecorator {
  return applyDecorators(
    ApiPropertyOptional({ type: String, format: 'date' }),
    IsOptional(),
    IsDateString({ strict: true }),
  );
}
