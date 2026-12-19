import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import {
  FilterFlag,
  FilterIds,
  FilterValues,
  buildOrderBy,
  buildSearchQuery,
  sortItems,
} from './list-query';

const Color = { RED: 'RED', BLUE: 'BLUE' } as const;

class ListCarsQueryDto extends buildSearchQuery(['name', 'doors'], ['name', 'plate']) {
  @FilterValues(Color, 'Color')
  readonly color?: (keyof typeof Color)[];

  @FilterIds()
  readonly ownerId?: string[];

  @FilterFlag()
  readonly electric?: boolean;
}

function readQuery(query: object) {
  const dto = plainToInstance(ListCarsQueryDto, query);
  return { dto, invalid: validateSync(dto).map(({ property }) => property) };
}

describe('buildSearchQuery', () => {
  describe('given a list that sorts by name and doors and searches name and plate', () => {
    it.each([
      [{ sort: 'name' }, []],
      [{ sort: '-doors' }, []],
      [{ sort: 'plate' }, ['sort']],
      [{ sort: '--name' }, ['sort']],
      [{ sort: ['name', 'doors'] }, ['sort']],
      [{ q: 'a', searchField: 'plate' }, []],
      [{ q: 'a', searchField: 'doors' }, ['searchField']],
      [{ q: 'a'.repeat(101) }, ['q']],
      [{ color: 'GREEN' }, ['color']],
      [{ color: ['RED', 'GREEN'] }, ['color']],
      [{ ownerId: 'an' }, ['ownerId']],
      [{ electric: 'yes' }, ['electric']],
    ])('when the query is %j, then the fields refused are %j', (query, fields) => {
      expect(readQuery(query).invalid).toEqual(fields);
    });

    it('when a filter has one value, then it is read as a list', () => {
      const { dto } = readQuery({ color: 'RED', electric: 'false' });

      expect(dto).toMatchObject({ color: ['RED'], electric: false, page: 1, pageSize: 20 });
    });
  });
});

describe('buildOrderBy', () => {
  describe('given the default order by name', () => {
    const columns = { doors: (direction: 'asc' | 'desc') => ({ doors: direction }) };
    const defaultOrder = [{ name: 'asc' }];

    it('when there is no sort, then the default order is used', () => {
      expect(buildOrderBy<'doors', object>(undefined, columns, defaultOrder)).toEqual([
        { name: 'asc' },
      ]);
    });

    it('when the sort is -doors, then equal rows keep the default order', () => {
      expect(buildOrderBy<'doors', object>('-doors', columns, defaultOrder)).toEqual([
        { doors: 'desc' },
        { name: 'asc' },
      ]);
    });
  });
});

describe('sortItems', () => {
  describe('given four cars, one without doors', () => {
    const cars = [
      { name: 'Đen', doors: 4 },
      { name: 'Ẩn', doors: 2 },
      { name: 'Em', doors: null },
      { name: 'Dê', doors: 4 },
    ];
    const readers = {
      name: (car: (typeof cars)[number]) => car.name,
      doors: (car: (typeof cars)[number]) => car.doors,
    };

    it.each([
      [undefined, ['Đen', 'Ẩn', 'Em', 'Dê']],
      ['name' as const, ['Ẩn', 'Dê', 'Đen', 'Em']],
      ['-name' as const, ['Em', 'Đen', 'Dê', 'Ẩn']],
      ['doors' as const, ['Ẩn', 'Đen', 'Dê', 'Em']],
      ['-doors' as const, ['Đen', 'Dê', 'Ẩn', 'Em']],
    ])('when they are sorted by %s, then the order is %j', (sort, names) => {
      expect(sortItems(cars, sort, readers).map(({ name }) => name)).toEqual(names);
    });
  });
});
