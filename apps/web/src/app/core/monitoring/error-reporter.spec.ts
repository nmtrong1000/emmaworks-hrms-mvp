import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { environment } from '@env/environment';
import { ErrorReporter } from './error-reporter';
import { createRumClient } from './rum-client';

jest.mock('./rum-client', () => ({ createRumClient: jest.fn() }));

describe('ErrorReporter', () => {
  const client = { recordPageView: jest.fn(), recordError: jest.fn() };
  let logged: jest.SpyInstance;

  const handle = async (error: unknown) => {
    TestBed.inject(ErrorHandler).handleError(error);
    await new Promise((resolve) => setTimeout(resolve));
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(createRumClient).mockReturnValue(client);
    logged = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useClass: ErrorReporter }],
    });
  });

  afterEach(() => {
    logged.mockRestore();
    environment.rumAppMonitorId = '';
    history.replaceState(null, '', '/');
  });

  describe('given the environment has an app monitor', () => {
    beforeEach(() => {
      environment.rumAppMonitorId = 'monitor-id';
    });

    it('when the app throws, then the error is sent with the path of the page, without its query', async () => {
      history.replaceState(null, '', '/leave?returnUrl=secret');
      const error = new Error('boom');

      await handle(error);

      expect(client.recordPageView).toHaveBeenCalledWith('/leave');
      expect(client.recordError).toHaveBeenCalledWith(error);
    });

    it('when the app throws, then the error is still written to the console', async () => {
      await handle(new Error('boom'));

      expect(logged).toHaveBeenCalled();
    });

    it('when an API request fails, then nothing is sent, because its URL can hold a searched name', async () => {
      await handle(new HttpErrorResponse({ status: 500, url: '/employees?search=An' }));

      expect(client.recordError).not.toHaveBeenCalled();
    });
  });

  describe('given the environment has no app monitor', () => {
    it('when the app throws, then nothing is sent', async () => {
      await handle(new Error('boom'));

      expect(createRumClient).not.toHaveBeenCalled();
    });
  });
});
