import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { LeaveTypesStore } from './leave-types-store';

const ANNUAL = { id: 't1', code: 'ANNUAL', active: true };

describe('LeaveTypesStore', () => {
  let store: LeaveTypesStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    store = TestBed.inject(LeaveTypesStore);
    http = TestBed.inject(HttpTestingController);
  });

  describe('given the leave types are loaded', () => {
    beforeEach(async () => {
      const loaded = firstValueFrom(store.load());
      http
        .expectOne((request) => request.url.endsWith('/leave-types'))
        .flush({ data: [ANNUAL], meta: { requestId: 'r' } });
      await loaded;
    });

    it('when they are loaded again, then they are not fetched again', async () => {
      await firstValueFrom(store.load());

      http.verify();
      expect(store.items()).toEqual([ANNUAL]);
    });
  });
});
