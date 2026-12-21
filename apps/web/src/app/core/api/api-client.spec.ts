import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api-client';
import { ApiError, getErrorKey } from './api-error';

describe('ApiClient', () => {
  let apiClient: ApiClient;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    apiClient = TestBed.inject(ApiClient);
    http = TestBed.inject(HttpTestingController);
  });

  describe('given the API is at localhost:3000', () => {
    it('when the API answers, then the data comes without the envelope', async () => {
      const health = { status: 'UP', database: { status: 'UP', serverTime: null } };

      const result = firstValueFrom(apiClient.get('/health'));
      http
        .expectOne('http://localhost:3000/health')
        .flush({ data: health, meta: { requestId: 'r' } });

      await expect(result).resolves.toEqual(health);
    });

    it('when the API answers with an error envelope, then it fails with an ApiError of its code', async () => {
      const result = firstValueFrom(apiClient.get('/health'));
      http
        .expectOne('http://localhost:3000/health')
        .flush(
          { error: { code: 'NOT_FOUND', message: 'x', details: [] }, meta: { requestId: 'r' } },
          { status: 404, statusText: 'Not Found' },
        );

      await expect(result).rejects.toEqual(new ApiError('NOT_FOUND', 404));
    });

    it.each([
      [429, 'RATE_LIMITED'],
      [503, 'SERVICE_UNAVAILABLE'],
      [504, 'TIMEOUT'],
    ])('when status %i comes without an envelope, then the code is %s', async (status, code) => {
      const result = firstValueFrom(apiClient.get('/health'));
      http.expectOne('http://localhost:3000/health').flush(null, { status, statusText: 'x' });

      await expect(result).rejects.toMatchObject({ code, status });
    });

    it('when the request never reaches the API, then the code is NETWORK_ERROR', async () => {
      const result = firstValueFrom(apiClient.get('/health'));
      http.expectOne('http://localhost:3000/health').error(new ProgressEvent('error'));

      await expect(result).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
    });

    it('when a path has parameters, then they are filled', async () => {
      const result = firstValueFrom(apiClient.get('/employees/{id}', { path: { id: 'a b' } }));
      http
        .expectOne('http://localhost:3000/employees/a%20b')
        .flush({ data: { id: 'a b' }, meta: {} });

      await expect(result).resolves.toEqual({ id: 'a b' });
    });

    it('when a list is fetched, then the query is sent and the items come with the paging', async () => {
      const result = firstValueFrom(
        apiClient.getPage('/employees', { query: { page: 2, q: 'An', hasAccount: false } }),
      );
      const request = http.expectOne(
        (candidate) => candidate.url === 'http://localhost:3000/employees',
      );
      request.flush({
        data: [],
        meta: { requestId: 'r', pagination: { page: 2, pageSize: 20, total: 21 } },
      });

      expect(request.request.params.toString()).toBe('page=2&q=An&hasAccount=false');
      await expect(result).resolves.toEqual({
        items: [],
        pagination: { page: 2, pageSize: 20, total: 21 },
      });
    });

    it('when a POST is sent, then its body goes out and the created data comes back', async () => {
      const created = firstValueFrom(
        apiClient.post('/administration/departments', { name: 'Kế toán' }),
      );
      const post = http.expectOne('http://localhost:3000/administration/departments');
      post.flush(
        { data: { id: '1', name: 'Kế toán', employeeCount: 0 }, meta: {} },
        { status: 201, statusText: 'Created' },
      );

      expect(post.request.method).toBe('POST');
      expect(post.request.body).toEqual({ name: 'Kế toán' });
      await expect(created).resolves.toEqual({ id: '1', name: 'Kế toán', employeeCount: 0 });
    });

    it('when a DELETE is sent, then nothing comes back', async () => {
      const deleted = firstValueFrom(
        apiClient.delete('/administration/departments/{id}', { path: { id: '1' } }),
      );
      const request = http.expectOne('http://localhost:3000/administration/departments/1');
      request.flush(null, { status: 204, statusText: 'No Content' });

      expect(request.request.method).toBe('DELETE');
      await expect(deleted).resolves.toBeUndefined();
    });
  });
});

describe('getErrorKey', () => {
  describe('given a translation key for each business error code', () => {
    it.each([
      [
        'a business error code',
        new ApiError('EMPLOYEES_OWN_PROFILE', 422),
        'errors.EMPLOYEES_OWN_PROFILE',
      ],
      ['an unknown code', new ApiError('SOMETHING_NEW', 422), 'errors.UNKNOWN'],
      ['an error that is not from the API', new Error('x'), 'errors.UNKNOWN'],
    ])('when the error is %s, then the key is %s', (_case, error, key) => {
      const result = getErrorKey(error);

      expect(result).toBe(key);
    });
  });
});
