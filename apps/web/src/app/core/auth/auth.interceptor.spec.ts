import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

function setUp(token: string | null) {
  const auth = {
    getAccessToken: jest.fn().mockResolvedValue(token),
    signOut: jest.fn().mockResolvedValue(undefined),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      { provide: AuthService, useValue: auth },
    ],
  });
  return {
    auth,
    http: TestBed.inject(HttpClient),
    controller: TestBed.inject(HttpTestingController),
    router: TestBed.inject(Router),
  };
}

/** Lets the interceptor's token lookup finish. */
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('authInterceptor', () => {
  it('adds the access token to API requests', async () => {
    const { http, controller } = setUp('token-1');
    const result = firstValueFrom(http.get('http://localhost:3000/me'));
    await tick();

    const request = controller.expectOne('http://localhost:3000/me');
    expect(request.request.headers.get('Authorization')).toBe('Bearer token-1');
    request.flush({});
    await result;
  });

  it('does not send the token anywhere else', async () => {
    const { http, controller } = setUp('token-1');
    const result = firstValueFrom(http.get('/assets/i18n/vi/common.json'));
    await tick();

    const request = controller.expectOne('/assets/i18n/vi/common.json');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
    await result;
  });

  it('AC-2.04 logs out and opens the login page when the API rejects the token', async () => {
    const { http, controller, auth, router } = setUp('expired');
    const navigate = jest.spyOn(router, 'navigate').mockResolvedValue(true);
    const result = firstValueFrom(http.get('http://localhost:3000/me')).catch(
      (error: unknown) => error,
    );
    await tick();

    controller
      .expectOne('http://localhost:3000/me')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    await result;
    await tick();

    expect(auth.signOut).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/' } });
  });
});
