import { firstValueFrom, from, toArray } from 'rxjs';
import { type ListState, keepRowsWhileLoading } from './list-state';

describe('keepRowsWhileLoading', () => {
  it('keeps the rows of the last page while the next one loads', async () => {
    const loaded: ListState<string> = { kind: 'loaded', items: ['An'], total: 1, isLoading: false };
    const states = await firstValueFrom(
      from<ListState<string>[]>([
        { kind: 'loading' },
        loaded,
        { kind: 'loading' },
        { ...loaded, items: [] },
      ]).pipe(keepRowsWhileLoading<string>(), toArray()),
    );

    expect(states).toEqual([
      { kind: 'loading' },
      loaded,
      { ...loaded, isLoading: true },
      { ...loaded, items: [] },
    ]);
  });
});
