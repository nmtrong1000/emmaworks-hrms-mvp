import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ShiftsStore } from './shifts-store';

const API = 'http://localhost:3000';
const SHIFT = {
  id: 's1',
  name: 'Hành chính',
  startTime: '08:30',
  endTime: '17:30',
  employeeCount: 3,
};

function flushPage(http: HttpTestingController, items: readonly object[]): void {
  http.expectOne(`${API}/administration/shifts?pageSize=100`).flush({
    data: items,
    meta: { requestId: 'r', pagination: { page: 1, pageSize: 100, total: items.length } },
  });
}

describe('ShiftsStore', () => {
  let store: ShiftsStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(ShiftsStore);
    http = TestBed.inject(HttpTestingController);
  });

  describe('given the shifts are loaded', () => {
    beforeEach(async () => {
      const loaded = firstValueFrom(store.load());
      flushPage(http, [SHIFT]);
      await loaded;
    });

    it('when they are loaded again, then they are not fetched again', async () => {
      await firstValueFrom(store.load());

      http.expectNone(`${API}/administration/shifts?pageSize=100`);
      expect(store.items()).toEqual([SHIFT]);
    });

    it('when they are invalidated and loaded, then they are fetched again', async () => {
      store.invalidate();
      const loaded = firstValueFrom(store.load());
      flushPage(http, []);
      await loaded;

      expect(store.items()).toEqual([]);
    });
  });
});
