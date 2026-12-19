import { inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, type ParamMap, Router, convertToParamMap } from '@angular/router';
import {
  type FilterValues,
  PAGE_SIZES,
  type TableConfig,
  type TableFilter,
  type TableView,
  getFilterKeys,
  hasSameValues,
  readPageSize,
  readSort,
} from './table-config';

const SEARCH_MAX_LENGTH = 100;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
/** Marks the navigations of the table itself, so it does not read back what it wrote. */
const OWN_NAVIGATION = 'table';

function isDay(value: string): boolean {
  return DAY.test(value) && !Number.isNaN(Date.parse(value));
}

function isFilterValue(tableFilter: TableFilter, value: string): boolean {
  if (tableFilter.kind === 'dates' || tableFilter.kind === 'day') {
    return isDay(value);
  }
  return typeof tableFilter.options === 'function'
    ? ID.test(value)
    : tableFilter.options.some((option) => option.value === value);
}

/** The search, filters, sorting and page of one table in the page address. */
export class TableAddress {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  constructor(
    private readonly config: Pick<
      TableConfig<never, object, string, string, string>,
      'columns' | 'filters' | 'prefix' | 'search'
    >,
    private readonly defaultFilters: FilterValues,
  ) {}

  /** Null when the address has nothing of this table; with anything of it, it is taken whole. */
  read(params: ParamMap = this.route.snapshot.queryParamMap): TableView | null {
    const { columns, search = [], filters = [] } = this.config;
    const keys = ['q', 'searchField', 'sort', 'page', 'pageSize'];
    const filterKeys = filters.flatMap(getFilterKeys);
    const isEmpty = ![...keys, ...filterKeys].some((key) => params.has(this.getParamName(key)));
    if (isEmpty) {
      return null;
    }
    const read = (key: string) => params.get(this.getParamName(key));
    const searchField = read('searchField');
    const page = Number(read('page'));
    return {
      q: search.length === 0 ? '' : (read('q') ?? '').slice(0, SEARCH_MAX_LENGTH),
      searchField: search.some(({ field }) => field === searchField) ? searchField : null,
      filters: this.readFilters(params),
      sort: readSort(columns, read('sort')),
      page: Number.isInteger(page) && page > 0 ? page : 1,
      pageSize: readPageSize(Number(read('pageSize'))),
    };
  }

  write(view: TableView): void {
    const target = this.router.currentNavigation()?.extractedUrl;
    // The user is already on the way to another page: a navigation here would stop theirs.
    if (target !== undefined && this.getPath(target.toString()) !== this.getPath(this.router.url)) {
      return;
    }
    // Two tables of a page may write at once: the second one stops the first, so it takes it along.
    const params = target?.queryParams ?? this.route.snapshot.queryParams;
    const address = this.buildParams(view);
    const known = convertToParamMap(params);
    const isWritten = Object.entries(address).every(([name, value]) => {
      const wanted = value === null ? [] : typeof value === 'string' ? [value] : value;
      return known.has(name) === (value !== null) && hasSameValues(known.getAll(name), wanted);
    });
    if (isWritten) {
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { ...params, ...address },
      replaceUrl: true,
      info: OWN_NAVIGATION,
    });
  }

  /** A link to the same page, such as its menu item, opens the list of that link. */
  follow(open: (view: TableView | null) => void): void {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
      const navigation = this.router.currentNavigation();
      if (navigation !== null && navigation.extras.info !== OWN_NAVIGATION) {
        open(this.read(params));
      }
    });
  }

  private readFilters(params: ParamMap): FilterValues {
    return Object.fromEntries(
      (this.config.filters ?? []).flatMap((tableFilter) =>
        getFilterKeys(tableFilter).map((key): [string, readonly string[]] => {
          const name = this.getParamName(key);
          const fallback = this.defaultFilters[key] ?? [];
          if (!params.has(name)) {
            return [key, fallback];
          }
          const given = params.getAll(name).filter((value) => value !== '');
          const known = given.filter((value) => isFilterValue(tableFilter, value));
          const isCleared = given.length === 0 && tableFilter.kind !== 'day';
          return [key, known.length > 0 || isCleared ? known : fallback];
        }),
      ),
    );
  }

  private buildParams(
    view: TableView,
  ): Readonly<Record<string, string | readonly string[] | null>> {
    const q = view.q.trim();
    const filters = (this.config.filters ?? []).flatMap((tableFilter) =>
      getFilterKeys(tableFilter).map((key): [string, string | readonly string[] | null] => {
        const values = view.filters[key] ?? [];
        if (values.length > 0) {
          return [key, values];
        }
        // Without it in the address, a default filter the user emptied comes back.
        return [key, (this.defaultFilters[key] ?? []).length > 0 ? '' : null];
      }),
    );
    const params: [string, string | readonly string[] | null][] = [
      ['q', q === '' ? null : q],
      ['searchField', view.searchField],
      ...filters,
      ['sort', view.sort],
      ['page', view.page === 1 ? null : String(view.page)],
      ['pageSize', view.pageSize === PAGE_SIZES[0] ? null : String(view.pageSize)],
    ];
    return Object.fromEntries(params.map(([key, value]) => [this.getParamName(key), value]));
  }

  private getParamName(key: string): string {
    return this.config.prefix === undefined ? key : `${this.config.prefix}.${key}`;
  }

  private getPath(url: string): string {
    return url.split('?')[0];
  }
}
