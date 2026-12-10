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

function setUp(): { store: ShiftsStore; http: HttpTestingController } {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return { store: TestBed.inject(ShiftsStore), http: TestBed.inject(HttpTestingController) };
}

function flushPage(http: HttpTestingController, items: readonly object[]): void {
  http.expectOne(`${API}/shifts?pageSize=100`).flush({
    data: items,
    meta: { requestId: 'r', pagination: { page: 1, pageSize: 100, total: items.length } },
  });
}

describe('ShiftsStore', () => {
  it('fetches the shifts once, and again after invalidate', async () => {
    const { store, http } = setUp();

    const first = firstValueFrom(store.load());
    flushPage(http, [SHIFT]);
    await first;
    await firstValueFrom(store.load());
    http.expectNone(`${API}/shifts?pageSize=100`);
    expect(store.items()).toEqual([SHIFT]);

    store.invalidate();
    const again = firstValueFrom(store.load());
    flushPage(http, []);
    await again;
    expect(store.items()).toEqual([]);
    http.verify();
  });
});
