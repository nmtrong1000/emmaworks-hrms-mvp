import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

/** Lets the interceptor's token lookup finish. */
const tick = () => new Promise((resolve) => setTimeout(resolve));

let auth: { getAccessToken: jest.Mock; signOut: jest.Mock };
let http: HttpClient;
let controller: HttpTestingController;

beforeEach(() => {
  auth = {
    getAccessToken: jest.fn().mockResolvedValue('token-1'),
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
  http = TestBed.inject(HttpClient);
  controller = TestBed.inject(HttpTestingController);
});

describe('authInterceptor', () => {
  describe('given the user has the access token token-1', () => {
    it('when the API is called, then the access token is sent', async () => {
      const result = firstValueFrom(http.get('http://localhost:3000/me'));
      await tick();
      const request = controller.expectOne('http://localhost:3000/me');
      request.flush({});
      await result;

      expect(request.request.headers.get('Authorization')).toBe('Bearer token-1');
    });

    it('when anything else is fetched, then no token is sent', async () => {
      const result = firstValueFrom(http.get('/assets/i18n/vi/common.json'));
      await tick();
      const request = controller.expectOne('/assets/i18n/vi/common.json');
      request.flush({});
      await result;

      expect(request.request.headers.has('Authorization')).toBe(false);
    });
  });
});

describe('AC-2.04 a request without a valid token is refused', () => {
  describe('given the user has a token the API no longer accepts', () => {
    it('when the API rejects the token, then the user is logged out and sees the login page', async () => {
      const navigate = jest.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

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
});
