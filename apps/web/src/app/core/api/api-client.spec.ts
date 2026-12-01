import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from './api-client';
import { ApiError } from './api-error';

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
});
