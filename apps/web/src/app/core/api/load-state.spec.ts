import { Subject, switchMap, throwError } from 'rxjs';
import { ApiError } from './api-error';
import { type LoadState, keepValueWhileLoading, loadValue } from './load-state';

describe('load state', () => {
  describe('given a value is on screen', () => {
    const load = () => {
      const requests = new Subject<Subject<string>>();
      const states: LoadState<string>[] = [];
      requests
        .pipe(
          switchMap((request) => loadValue(request)),
          keepValueWhileLoading<string>(),
        )
        .subscribe((state) => states.push(state));
      const first = new Subject<string>();
      requests.next(first);
      first.next('March');
      return { requests, states };
    };

    it('when the next value loads, then the old one stays and is marked as loading', () => {
      const { requests, states } = load();

      requests.next(new Subject<string>());

      expect(states).toEqual([
        { kind: 'loading' },
        { kind: 'loaded', value: 'March', isLoading: false },
        { kind: 'loaded', value: 'March', isLoading: true },
      ]);
    });
  });

  describe('given a request that the API refuses', () => {
    it('when it is loaded, then the state has the translation key of the error', () => {
      const states: LoadState<string>[] = [];

      loadValue<string>(
        throwError(() => new ApiError('ATTENDANCE_MONTH_IN_FUTURE', 422)),
      ).subscribe((state) => states.push(state));

      expect(states.at(-1)).toEqual({
        kind: 'failed',
        errorKey: 'errors.ATTENDANCE_MONTH_IN_FUTURE',
      });
    });
  });
});
