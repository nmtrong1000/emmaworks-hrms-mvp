import type { Observable } from 'rxjs';
import type { Page } from '@app/core/api/api-client';

export const PAGE_SIZES: readonly number[] = [20, 50, 100];
/** The key of the column without a header that holds the buttons of a row. */
export const ACTIONS_COLUMN = 'actions';

type ListParam = 'page' | 'pageSize' | 'q' | 'searchField' | 'sort';
type SortFieldOf<Query> = Query extends { sort?: infer Sort }
  ? Exclude<Sort, `-${string}` | undefined> & string
  : never;
type SearchFieldOf<Query> = Query extends { searchField?: infer Field }
  ? Exclude<Field, undefined> & string
  : never;
type FilterKeyOf<Query> = Exclude<keyof Query, ListParam> & string;

export interface TableColumn<Row, SortField = string> {
  readonly key: string;
  /** A translation key. */
  readonly label: string;
  readonly sort?: SortField;
  readonly numeric?: boolean;
  /** The content of a cell without a template of its own. */
  text?(row: Row): string | number | null;
}

export interface SearchField<Field = string> {
  readonly field: Field;
  readonly label: string;
}

export interface FilterOption {
  readonly value: string;
  /** A translation key, for a fixed value. */
  readonly label?: string;
  /** The name itself, for a record such as a department. */
  readonly text?: string;
}

interface ValuesFilter<Key> {
  /** A flag takes "true" or "false"; both together mean no filter. */
  readonly kind: 'values' | 'flag';
  readonly key: Key;
  readonly label: string;
  /** A function for options that load after the page opens. */
  readonly options: readonly FilterOption[] | (() => readonly FilterOption[]);
  readonly default?: readonly string[];
}

/** Two days, `from` and `to`, both included; each may be open. */
interface DatesFilter {
  readonly kind: 'dates';
  readonly label: string;
}

/** One day that is always set. */
interface DayFilter<Key> {
  readonly kind: 'day';
  readonly key: Key;
  readonly label: string;
  readonly default: string;
  readonly max?: string;
}

export type TableFilter<Key = string> = ValuesFilter<Key> | DatesFilter | DayFilter<Key>;
export type FilterValues = Readonly<Partial<Record<string, readonly string[]>>>;

export interface TableConfig<
  Row,
  Query,
  SortField = SortFieldOf<Query>,
  Field = SearchFieldOf<Query>,
  FilterKey = FilterKeyOf<Query>,
> {
  /** Names what the browser keeps for this table. */
  readonly name: string;
  /** Put before the names in the page address when the page has more than one table. */
  readonly prefix?: string;
  /** The first column always shows, and so do the actions. */
  readonly columns: readonly TableColumn<NoInfer<Row>, SortField>[];
  /** Without it there is no search box. */
  readonly search?: readonly SearchField<Field>[];
  /** Without it there is no filter button. */
  readonly filters?: readonly TableFilter<FilterKey>[];
  readonly hasSettings?: boolean;
  readonly hasPaging?: boolean;
  readonly load: (query: Query) => Observable<Page<readonly Row[]>>;
  /** Loads page 1 again when what it reads changes, such as the month above the table. */
  readonly reloadOn?: () => unknown;
}

export interface TableView {
  readonly q: string;
  readonly searchField: string | null;
  readonly filters: FilterValues;
  readonly sort: string | null;
  readonly page: number;
  readonly pageSize: number;
}

export interface TableSort {
  readonly field: string;
  readonly direction: 'asc' | 'desc';
}

export function getFilterKeys(tableFilter: TableFilter): readonly string[] {
  return tableFilter.kind === 'dates' ? ['from', 'to'] : [tableFilter.key];
}

export function getFilterOptions(tableFilter: TableFilter): readonly FilterOption[] {
  if (tableFilter.kind !== 'values' && tableFilter.kind !== 'flag') {
    return [];
  }
  return typeof tableFilter.options === 'function' ? tableFilter.options() : tableFilter.options;
}

export function getDefaultFilters(filters: readonly TableFilter[]): FilterValues {
  return Object.fromEntries(
    filters.flatMap((tableFilter): [string, readonly string[]][] => {
      switch (tableFilter.kind) {
        case 'dates':
          return [];
        case 'day':
          return [[tableFilter.key, [tableFilter.default]]];
        default:
          return [[tableFilter.key, tableFilter.default ?? []]];
      }
    }),
  );
}

export function hasSameValues(a: readonly string[] = [], b: readonly string[] = []): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

export function readSort(columns: readonly TableColumn<never>[], value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const field = value.replace(/^-/, '');
  return columns.some(({ sort }) => sort === field) ? value : null;
}

export function readPageSize(value: unknown): number {
  return PAGE_SIZES.find((size) => size === value) ?? PAGE_SIZES[0];
}

export function toEnumOptions(enumName: string, values: readonly string[]): FilterOption[] {
  return values.map((value) => ({ value, label: `enums.${enumName}.${value}` }));
}

export function toRecordOptions(
  records: readonly { readonly id: string; readonly name: string }[],
): FilterOption[] {
  return records.map(({ id, name }) => ({ value: id, text: name }));
}
