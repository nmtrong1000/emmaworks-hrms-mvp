import { DOCUMENT, type Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import {
  type Observable,
  debounce,
  distinctUntilChanged,
  filter,
  of,
  switchMap,
  tap,
  timer,
} from 'rxjs';
import type { Page } from '@app/core/api/api-client';
import { type ListState, keepRowsWhileLoading, loadList } from '@app/core/api/list-state';
import { TableAddress } from './table-address';
import {
  ACTIONS_COLUMN,
  type FilterValues,
  PAGE_SIZES,
  type SearchField,
  type TableColumn,
  type TableConfig,
  type TableFilter,
  type TableSort,
  type TableView,
  getDefaultFilters,
  getFilterKeys,
  hasSameValues,
  readPageSize,
  readSort,
} from './table-config';

const SEARCH_DELAY_MS = 500;

interface Settings {
  readonly order: readonly string[];
  readonly hidden: readonly string[];
  readonly sort: string | null;
  readonly pageSize: number;
}

function readStrings(source: object, key: string): string[] {
  const value: unknown = Reflect.get(source, key);
  return Array.isArray(value)
    ? value.filter((item: unknown): item is string => typeof item === 'string')
    : [];
}

/** The search, filters, sorting, page and columns of one table, and the rows they give. */
export class TableState<Row> {
  private readonly storage = inject(DOCUMENT).defaultView?.localStorage;

  readonly columns: readonly TableColumn<Row>[];
  readonly search: readonly SearchField[];
  readonly filters: readonly TableFilter[];
  readonly hasSettings: boolean;
  readonly hasPaging: boolean;
  /** The columns a user may hide and move. */
  readonly optionalColumns: Signal<readonly TableColumn<Row>[]>;
  readonly visibleColumns: Signal<readonly TableColumn<Row>[]>;
  readonly state: Signal<ListState<Row>>;

  private readonly address: TableAddress;
  private readonly defaultFilters: FilterValues;
  private readonly defaultOrder: readonly string[];
  private readonly order: ReturnType<typeof signal<readonly string[]>>;
  private readonly hidden: ReturnType<typeof signal<readonly string[]>>;
  private readonly current: ReturnType<typeof signal<TableView>>;
  private readonly version = signal(0);
  private readonly isStarted = signal(false);
  /** Only typing waits; every other change loads at once, with the text typed so far. */
  private isTyping = false;

  readonly view: Signal<TableView>;
  readonly sort = computed((): TableSort | null => {
    const { sort } = this.current();
    if (sort === null) {
      return null;
    }
    return sort.startsWith('-')
      ? { field: sort.slice(1), direction: 'desc' }
      : { field: sort, direction: 'asc' };
  });
  readonly activeFilters = computed(() =>
    this.filters.filter((tableFilter) =>
      getFilterKeys(tableFilter).some((key) => this.getFilterValues(key).length > 0),
    ),
  );
  /** True when the search or the filters leave out rows the list shows when it opens. */
  readonly isNarrowed = computed(
    () =>
      this.current().q.trim() !== '' ||
      this.filters
        .flatMap(getFilterKeys)
        .some((key) => !hasSameValues(this.getFilterValues(key), this.defaultFilters[key])),
  );

  constructor(private readonly config: TableConfig<Row, object, string, string, string>) {
    this.columns = config.columns;
    this.search = config.search ?? [];
    this.filters = config.filters ?? [];
    this.hasSettings = config.hasSettings ?? true;
    this.hasPaging = config.hasPaging ?? true;
    this.defaultFilters = getDefaultFilters(this.filters);
    this.defaultOrder = config.columns
      .slice(1)
      .map(({ key }) => key)
      .filter((key) => key !== ACTIONS_COLUMN);

    const settings = this.readSettings();
    this.order = signal(settings.order);
    this.hidden = signal(settings.hidden);
    this.address = new TableAddress(config, this.defaultFilters);
    this.current = signal(this.address.read() ?? this.getFirstView());
    this.view = this.current.asReadonly();
    this.optionalColumns = computed(() => this.order().flatMap((key) => this.findColumns(key)));
    this.visibleColumns = computed(() => [
      ...config.columns.slice(0, 1),
      ...this.optionalColumns().filter(({ key }) => !this.hidden().includes(key)),
      ...this.findColumns(ACTIONS_COLUMN),
    ]);

    this.address.follow((view) => {
      this.isTyping = false;
      this.current.set(view ?? this.getFirstView());
    });
    this.state = this.createState();
  }

  /** The table loads once it is on screen, so a table in a closed tab asks for nothing. */
  start(): void {
    this.isStarted.set(true);
  }

  reload(): void {
    this.version.update((version) => version + 1);
  }

  getFilterValues(key: string): readonly string[] {
    return this.current().filters[key] ?? [];
  }

  isVisible(column: TableColumn<Row>): boolean {
    return !this.hidden().includes(column.key);
  }

  setSearch(q: string): void {
    this.change({ q });
    this.isTyping = true;
  }

  setSearchField(searchField: string | null): void {
    this.change({ searchField });
  }

  setFilters(filters: FilterValues): void {
    this.change({ filters });
  }

  resetFilters(): void {
    this.change({ filters: this.defaultFilters });
  }

  clear(): void {
    this.change({ q: '', filters: this.defaultFilters });
  }

  setSort(sort: TableSort | null): void {
    this.change({
      sort: sort === null ? null : `${sort.direction === 'desc' ? '-' : ''}${sort.field}`,
    });
    this.saveSettings();
  }

  /** Ascending, then descending, then the order the list opens with. */
  toggleSort(field: string): void {
    const sort = this.sort();
    if (sort?.field !== field) {
      this.setSort({ field, direction: 'asc' });
    } else {
      this.setSort(sort.direction === 'asc' ? { field, direction: 'desc' } : null);
    }
  }

  setPage(page: number, pageSize: number): void {
    this.current.update((view) => ({
      ...view,
      page: pageSize === view.pageSize ? page : 1,
      pageSize,
    }));
    this.saveSettings();
  }

  toggleColumn(column: TableColumn<Row>): void {
    this.hidden.update((hidden) =>
      hidden.includes(column.key)
        ? hidden.filter((key) => key !== column.key)
        : [...hidden, column.key],
    );
    this.saveSettings();
  }

  moveColumn(from: number, to: number): void {
    this.order.update((order) => {
      if (to < 0 || to >= order.length) {
        return order;
      }
      const rest = order.filter((_key, index) => index !== from);
      return [...rest.slice(0, to), order[from], ...rest.slice(to)];
    });
    this.saveSettings();
  }

  resetSettings(): void {
    this.order.set(this.defaultOrder);
    this.hidden.set([]);
    this.change({ sort: null, pageSize: PAGE_SIZES[0] });
    this.saveSettings();
  }

  /** What the table shows when the address says nothing about it. */
  private getFirstView(): TableView {
    const { sort, pageSize } = this.readSettings();
    return { q: '', searchField: null, filters: this.defaultFilters, sort, page: 1, pageSize };
  }

  private change(change: Partial<TableView>): void {
    this.isTyping = false;
    this.current.update((view) => ({ ...view, ...change, page: 1 }));
  }

  private findColumns(key: string): readonly TableColumn<Row>[] {
    return this.columns.filter((column) => column.key === key);
  }

  private createState(): Signal<ListState<Row>> {
    const source = computed(() => this.config.reloadOn?.());
    let isFirst = true;
    effect(() => {
      source();
      if (!isFirst) {
        untracked(() => {
          this.change({});
        });
      }
      isFirst = false;
    });

    const request = computed(() => ({
      isStarted: this.isStarted(),
      view: this.current(),
      key: JSON.stringify(this.buildQuery(this.current())),
      version: this.version(),
      source: source(),
    }));
    const states = toObservable(request).pipe(
      filter(({ isStarted }) => isStarted),
      debounce(() => (this.isTyping ? timer(SEARCH_DELAY_MS) : of(null))),
      tap(({ view }) => {
        this.address.write(view);
      }),
      distinctUntilChanged(
        (a, b) => a.key === b.key && a.version === b.version && a.source === b.source,
      ),
      switchMap(({ view }) =>
        loadList(this.config.load(this.buildQuery(view))).pipe(
          tap((state) => {
            this.leaveMissingPage(state, view);
          }),
        ),
      ),
      keepRowsWhileLoading<Row>(),
    );
    return toSignal(states, { initialValue: { kind: 'loading' } satisfies ListState<Row> });
  }

  /** The last row of the last page was deleted, or the address has a page past the end. */
  private leaveMissingPage(state: ListState<Row>, view: TableView): void {
    if (state.kind === 'loaded' && state.items.length === 0 && state.total > 0 && view.page > 1) {
      this.current.update((current) => ({
        ...current,
        page: Math.max(1, Math.min(view.page - 1, Math.ceil(state.total / view.pageSize))),
      }));
    }
  }

  private buildQuery(view: TableView): object {
    const q = view.q.trim();
    const filters = this.filters.flatMap((tableFilter): [string, unknown][] =>
      getFilterKeys(tableFilter).flatMap((key): [string, unknown][] => {
        const values = view.filters[key] ?? [];
        if (values.length === 0 || (tableFilter.kind === 'flag' && values.length > 1)) {
          return [];
        }
        return [[key, tableFilter.kind === 'values' ? values : values[0]]];
      }),
    );
    return {
      ...Object.fromEntries(filters),
      ...(q === '' ? {} : { q }),
      ...(q === '' || view.searchField === null ? {} : { searchField: view.searchField }),
      ...(view.sort === null ? {} : { sort: view.sort }),
      ...(this.hasPaging ? { page: view.page, pageSize: view.pageSize } : {}),
    };
  }

  private getSettingsKey(): string {
    return `table.${this.config.name}`;
  }

  private readSettings(): Settings {
    let saved: unknown = null;
    try {
      saved = JSON.parse(this.storage?.getItem(this.getSettingsKey()) ?? 'null');
    } catch {
      // Not written by the app: the table opens with its defaults.
    }
    if (typeof saved !== 'object' || saved === null) {
      return { order: this.defaultOrder, hidden: [], sort: null, pageSize: PAGE_SIZES[0] };
    }
    const order = readStrings(saved, 'order').filter((key) => this.defaultOrder.includes(key));
    return {
      order: [...new Set([...order, ...this.defaultOrder])],
      hidden: readStrings(saved, 'hidden').filter((key) => this.defaultOrder.includes(key)),
      sort: readSort(this.columns, Reflect.get(saved, 'sort')),
      pageSize: readPageSize(Reflect.get(saved, 'pageSize')),
    };
  }

  private saveSettings(): void {
    const { sort, pageSize } = this.current();
    const settings: Settings = { order: this.order(), hidden: this.hidden(), sort, pageSize };
    this.storage?.setItem(this.getSettingsKey(), JSON.stringify(settings));
  }
}

/** Call it where `inject` works, such as a field of the page. */
export function createTable<Row, Query extends object>(
  config: TableConfig<Row, Query>,
): TableState<Row> {
  return new TableState<Row>({
    ...config,
    // The state builds the query only from the fields of this config, which are checked against it.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions
    load: (query) => config.load(query as Query),
  });
}

type SortValue = string | number | null;

/** A page of rows that are already in the browser. */
export function loadRows<Row>(
  rows: readonly Row[],
  sort: string | undefined,
  readers: Readonly<Record<string, (row: Row) => SortValue>>,
): Observable<Page<readonly Row[]>> {
  const isDescending = sort?.startsWith('-') ?? false;
  const reader = sort === undefined ? undefined : readers[sort.replace(/^-/, '')];
  const items =
    reader === undefined
      ? rows
      : [...rows].sort((a, b) => compareValues(reader(a), reader(b), isDescending));
  return of({ items, pagination: { page: 1, pageSize: rows.length, total: rows.length } });
}

/** A missing value comes last in both directions, as in the API. */
function compareValues(a: SortValue, b: SortValue, isDescending: boolean): number {
  if (a === null || b === null) {
    return Number(a === null) - Number(b === null);
  }
  const order =
    typeof a === 'number' && typeof b === 'number'
      ? a - b
      : String(a).localeCompare(String(b), 'vi');
  return isDescending ? -order : order;
}
