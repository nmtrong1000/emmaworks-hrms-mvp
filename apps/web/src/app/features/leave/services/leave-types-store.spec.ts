import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { LeaveTypesStore } from './leave-types-store';

describe('LeaveTypesStore', () => {
  it('fetches the leave types once and reuses them', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(LeaveTypesStore);

    const first = firstValueFrom(store.load());
    http
      .expectOne((request) => request.url.endsWith('/leave-types'))
      .flush({ data: [{ id: 't1', code: 'ANNUAL', active: true }], meta: { requestId: 'r' } });
    await first;
    await firstValueFrom(store.load());

    http.verify();
    expect(store.items()).toEqual([{ id: 't1', code: 'ANNUAL', active: true }]);
  });
});
