import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Component } from '@angular/core';
import { NEVER, of } from 'rxjs';
import type { TableFilter } from './table-config';
import { type TableState, createTable, loadRows } from './table-state';

interface Car {
  readonly name: string;
  readonly doors: number | null;
}

interface CarQuery {
  page?: number;
  pageSize?: number;
  q?: string;
  searchField?: 'name' | 'plate';
  sort?: 'name' | '-name' | 'doors' | '-doors';
  color?: ('RED' | 'BLUE')[];
  ownerId?: string[];
  electric?: boolean;
  from?: string;
  to?: string;
  day?: string;
}

type CarFilterKey = 'color' | 'ownerId' | 'electric' | 'from' | 'to' | 'day';

const ID = '0f8fad5b-d9cb-469f-a165-70867728950e';
const COLOR: TableFilter<CarFilterKey> = {
  kind: 'values',
  key: 'color',
  label: 'color',
  options: [{ value: 'RED' }, { value: 'BLUE' }],
  default: ['RED'],
};

let queries: CarQuery[];
let total: number;
const month = signal('2027-03');
const owners = signal([{ value: ID, text: 'An' }]);

function createCars(): TableState<Car> {
  return createTable({
    name: 'cars',
    columns: [
      { key: 'name', label: 'name', sort: 'name' },
      { key: 'doors', label: 'doors', sort: 'doors' },
      { key: 'color', label: 'color' },
      { key: 'actions', label: 'actions' },
    ],
    search: [
      { field: 'name', label: 'name' },
      { field: 'plate', label: 'plate' },
    ],
    filters: [
      COLOR,
      { kind: 'values', key: 'ownerId', label: 'owner', options: owners },
      {
        kind: 'flag',
        key: 'electric',
        label: 'electric',
        options: [{ value: 'true' }, { value: 'false' }],
      },
      { kind: 'dates', label: 'bought' },
      { kind: 'day', key: 'day', label: 'day', default: '2027-03-01' },
    ],
    reloadOn: month,
    load: (query: CarQuery) => {
      queries.push(query);
      if (total < 0) {
        return NEVER;
      }
      const items: Car[] =
        (query.page ?? 1) > Math.ceil(total / 20) ? [] : [{ name: 'A', doors: 4 }];
      return of({ items, pagination: { page: 1, pageSize: 20, total } });
    },
  });
}

@Component({ selector: 'app-cars', template: '' })
class CarsPage {
  readonly table = createCars();

  constructor() {
    this.table.start();
  }
}

let harness: RouterTestingHarness;

async function open(address: string): Promise<TableState<Car>> {
  const { table } = await harness.navigateByUrl(address, CarsPage);
  await settle();
  return table;
}

async function settle(): Promise<void> {
  await harness.fixture.whenStable();
  await harness.fixture.whenStable();
}

function getAddress(): string {
  return TestBed.inject(Router).url;
}

beforeEach(async () => {
  localStorage.clear();
  queries = [];
  total = 45;
  month.set('2027-03');
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: 'cars', component: CarsPage }])],
  });
  harness = await RouterTestingHarness.create();
});

describe('AC-12.07 the page address holds the list', () => {
  describe('given the list opens red cars by default', () => {
    it.each([
      ['/cars', { color: ['RED'], page: 1, pageSize: 20 }],
      ['/cars?color=', { page: 1, pageSize: 20 }],
      ['/cars?color=GREEN', { color: ['RED'], page: 1, pageSize: 20 }],
      ['/cars?color=BLUE&color=RED', { color: ['BLUE', 'RED'], page: 1, pageSize: 20 }],
      ['/cars?q=an&searchField=plate', { q: 'an', searchField: 'plate' }],
      ['/cars?q=an&searchField=owner', { q: 'an', searchField: undefined }],
      ['/cars?sort=-doors&page=2', { sort: '-doors', page: 2, pageSize: 20 }],
      ['/cars?sort=color&pageSize=7&page=x', { sort: undefined, page: 1, pageSize: 20 }],
      [`/cars?ownerId=${ID}&ownerId=an`, { ownerId: [ID] }],
      ['/cars?electric=true', { electric: 'true' }],
      ['/cars?electric=true&electric=false', { electric: undefined }],
      ['/cars?from=2027-03-01&to=2027-13-01', { from: '2027-03-01', to: undefined }],
    ])('when %s opens, then the list asks for %j', async (address, query) => {
      await open(address);

      expect({ ...queries.at(-1) }).toMatchObject(
        Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined)),
      );
      for (const [key, value] of Object.entries(query)) {
        if (value === undefined) expect(queries.at(-1)).not.toHaveProperty(key);
      }
    });

    it('when the default filter is removed, then the address says so', async () => {
      const table = await open('/cars');
      table.setFilters({ ...table.view().filters, color: [] });
      await settle();

      expect(getAddress()).toBe('/cars?color=&day=2027-03-01');
    });

    it('when the user chooses a search field without text, then only the address changes', async () => {
      const table = await open('/cars');
      table.setSearchField('plate');
      await settle();

      expect(getAddress()).toBe('/cars?color=RED&day=2027-03-01&searchField=plate');
      expect(queries).toHaveLength(1);
    });

    it('when the user sorts and turns the page, then both are in the address', async () => {
      const table = await open('/cars');
      table.setSort({ field: 'doors', direction: 'desc' });
      table.setPage(2, 20);
      await settle();

      expect(getAddress()).toBe('/cars?color=RED&day=2027-03-01&sort=-doors&page=2');
    });

    it('when a link to the same page without a filter is opened, then the list starts again', async () => {
      await open('/cars?q=an');
      await TestBed.inject(Router).navigateByUrl('/cars');
      await settle();

      expect(queries.at(-1)).not.toHaveProperty('q');
    });
  });
});

describe('AC-12.06 the browser keeps the settings of a table', () => {
  describe('given the user hid, moved and sorted columns and searched with 50 rows a page', () => {
    beforeEach(async () => {
      const table = await open('/cars');
      table.moveColumn(0, 1);
      table.toggleColumn({ key: 'doors', label: 'doors' });
      table.setSort({ field: 'name', direction: 'desc' });
      table.setPage(1, 50);
      table.setSearch('an');
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [provideRouter([{ path: 'cars', component: CarsPage }])],
      });
      harness = await RouterTestingHarness.create();
    });

    it('when the list opens again, then all but the search is as it was', async () => {
      const table = await open('/cars');

      expect(queries.at(-1)).toMatchObject({ sort: '-name', pageSize: 50 });
      expect(queries.at(-1)).not.toHaveProperty('q');
      expect(table.optionalColumns().map(({ key }) => key)).toEqual(['color', 'doors']);
      expect(table.visibleColumns().map(({ key }) => key)).toEqual(['name', 'color', 'actions']);
    });

    it('when a link with a search opens, then its sorting and page size are used', async () => {
      await open('/cars?q=an');

      expect(queries.at(-1)).toMatchObject({ q: 'an', pageSize: 20 });
      expect(queries.at(-1)).not.toHaveProperty('sort');
    });

    it('when the user resets the settings, then the defaults are back', async () => {
      const table = await open('/cars');
      table.resetSettings();
      await settle();

      expect(table.visibleColumns().map(({ key }) => key)).toEqual([
        'name',
        'doors',
        'color',
        'actions',
      ]);
      expect(queries.at(-1)).toMatchObject({ pageSize: 20 });
    });
  });

  describe('given the browser holds something the app did not write', () => {
    it.each(['{', '7', '{"order":"x","hidden":[1],"sort":3,"pageSize":"a"}'])(
      'when the list opens with %s, then it shows its defaults',
      async (saved) => {
        localStorage.setItem('table.cars', saved);

        const table = await open('/cars');

        expect(table.visibleColumns()).toHaveLength(4);
        expect(queries.at(-1)).toMatchObject({ page: 1, pageSize: 20 });
      },
    );
  });
});

describe('AC-12.02 a column sorts in three steps', () => {
  describe('given the list is in its default order', () => {
    it('when a column is toggled three times, then it is ascending, descending and default', async () => {
      const table = await open('/cars');

      const sorts = [1, 2, 3].map(() => {
        table.toggleSort('doors');
        return table.sort()?.direction;
      });

      expect(sorts).toEqual(['asc', 'desc', undefined]);
    });
  });
});

describe('paging of a table', () => {
  describe('given the user is on page 2 of 3', () => {
    it('when the month above the table changes, then page 1 loads', async () => {
      await open('/cars?page=2');
      month.set('2027-04');
      await settle();

      expect(queries.at(-1)).toMatchObject({ page: 1 });
    });

    it('when only one page is left, then that page loads', async () => {
      const table = await open('/cars?page=3');
      total = 15;
      table.reload();
      await settle();

      expect(queries.at(-1)).toMatchObject({ page: 1 });
    });
  });
});

describe('loadRows', () => {
  describe('given three cars, one without doors', () => {
    const cars: Car[] = [
      { name: 'Đen', doors: null },
      { name: 'Dê', doors: 4 },
      { name: 'Ẩn', doors: 2 },
    ];

    it.each([
      [undefined, ['Đen', 'Dê', 'Ẩn']],
      ['name', ['Ẩn', 'Dê', 'Đen']],
      ['doors', ['Ẩn', 'Dê', 'Đen']],
      ['-doors', ['Dê', 'Ẩn', 'Đen']],
    ])('when the sort is %s, then the order is %j', (sort, names) => {
      let rows: readonly Car[] = [];
      loadRows(cars, sort, { name: (car) => car.name, doors: (car) => car.doors }).subscribe(
        ({ items }) => {
          rows = items;
        },
      );

      expect(rows.map(({ name }) => name)).toEqual(names);
    });
  });
});
