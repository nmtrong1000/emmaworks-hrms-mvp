import { firstValueFrom, from, toArray } from 'rxjs';
import { type ListState, keepRowsWhileLoading } from './list-state';

describe('keepRowsWhileLoading', () => {
  describe('given a page with An is loaded', () => {
    let loaded: Extract<ListState<string>, { kind: 'loaded' }>;

    beforeEach(() => {
      loaded = { kind: 'loaded', items: ['An'], total: 1, isLoading: false };
    });

    it('when the next page loads, then the rows of the last page stay until it arrives', async () => {
      const source = from<ListState<string>[]>([
        { kind: 'loading' },
        loaded,
        { kind: 'loading' },
        { ...loaded, items: [] },
      ]);

      const states = await firstValueFrom(source.pipe(keepRowsWhileLoading<string>(), toArray()));

      expect(states).toEqual([
        { kind: 'loading' },
        loaded,
        { ...loaded, isLoading: true },
        { ...loaded, items: [] },
      ]);
    });
  });
});
