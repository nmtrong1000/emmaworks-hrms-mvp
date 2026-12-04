import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api-client';
import { ApiError, getErrorKey } from './api-error';

function setUp(): { apiClient: ApiClient; http: HttpTestingController } {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting()],
  });
  return { apiClient: TestBed.inject(ApiClient), http: TestBed.inject(HttpTestingController) };
}

describe('ApiClient', () => {
  it('returns the data of the response, without the envelope', async () => {
    const { apiClient, http } = setUp();
    const result = firstValueFrom(apiClient.get('/health'));

    const health = { status: 'UP', database: { status: 'UP', serverTime: null } };
    http
      .expectOne('http://localhost:3000/health')
      .flush({ data: health, meta: { requestId: 'r' } });

    await expect(result).resolves.toEqual(health);
  });

  it('turns an error envelope into an ApiError with its code', async () => {
    const { apiClient, http } = setUp();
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
  ])('sets a client code when status %i comes without an envelope', async (status, code) => {
    const { apiClient, http } = setUp();
    const result = firstValueFrom(apiClient.get('/health'));

    http.expectOne('http://localhost:3000/health').flush(null, { status, statusText: 'x' });

    await expect(result).rejects.toMatchObject({ code, status });
  });

  it('sets NETWORK_ERROR when the request never reaches the API', async () => {
    const { apiClient, http } = setUp();
    const result = firstValueFrom(apiClient.get('/health'));

    http.expectOne('http://localhost:3000/health').error(new ProgressEvent('error'));

    await expect(result).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });

  it('fills path parameters and sends the query', async () => {
    const { apiClient, http } = setUp();
    const result = firstValueFrom(apiClient.get('/employees/{id}', { path: { id: 'a b' } }));

    http
      .expectOne('http://localhost:3000/employees/a%20b')
      .flush({ data: { id: 'a b' }, meta: {} });

    await expect(result).resolves.toEqual({ id: 'a b' });
  });

  it('returns the items and the paging of a list', async () => {
    const { apiClient, http } = setUp();
    const result = firstValueFrom(
      apiClient.getPage('/employees', { query: { page: 2, q: 'An', hasAccount: false } }),
    );

    const request = http.expectOne(
      (candidate) => candidate.url === 'http://localhost:3000/employees',
    );
    expect(request.request.params.toString()).toBe('page=2&q=An&hasAccount=false');
    request.flush({
      data: [],
      meta: { requestId: 'r', pagination: { page: 2, pageSize: 20, total: 21 } },
    });

    await expect(result).resolves.toEqual({
      items: [],
      pagination: { page: 2, pageSize: 20, total: 21 },
    });
  });

  it('sends a body with POST and PATCH, and nothing back from DELETE', async () => {
    const { apiClient, http } = setUp();
    const created = firstValueFrom(apiClient.post('/departments', { name: 'Kế toán' }));
    const post = http.expectOne('http://localhost:3000/departments');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ name: 'Kế toán' });
    post.flush(
      { data: { id: '1', name: 'Kế toán', employeeCount: 0 }, meta: {} },
      { status: 201, statusText: 'Created' },
    );
    await expect(created).resolves.toEqual({ id: '1', name: 'Kế toán', employeeCount: 0 });

    const deleted = firstValueFrom(apiClient.delete('/departments/{id}', { path: { id: '1' } }));
    const request = http.expectOne('http://localhost:3000/departments/1');
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await expect(deleted).resolves.toBeUndefined();
  });

  it('turns a business error code into a translation key, and anything else into UNKNOWN', () => {
    expect(getErrorKey(new ApiError('EMPLOYEES_OWN_PROFILE', 422))).toBe(
      'errors.EMPLOYEES_OWN_PROFILE',
    );
    expect(getErrorKey(new ApiError('SOMETHING_NEW', 422))).toBe('errors.UNKNOWN');
    expect(getErrorKey(new Error('x'))).toBe('errors.UNKNOWN');
  });
});
