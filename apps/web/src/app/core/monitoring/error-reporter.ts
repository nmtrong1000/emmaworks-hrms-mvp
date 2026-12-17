import { HttpErrorResponse } from '@angular/common/http';
import { ErrorHandler, Injectable } from '@angular/core';
import { environment } from '@env/environment';
import type { RumClient } from './rum-client';

/** Resolves to `null` when the environment has no app monitor or the client cannot start. */
async function loadClient(): Promise<RumClient | null> {
  if (environment.rumAppMonitorId === '') {
    return null;
  }
  try {
    // Through a file of our own: importing the package itself here would bundle all of it.
    const { createRumClient } = await import('./rum-client');
    return createRumClient(environment.rumAppMonitorId);
  } catch {
    return null;
  }
}

@Injectable()
export class ErrorReporter extends ErrorHandler {
  // Loaded at start-up: after a new deploy the chunk of an open tab no longer exists.
  private readonly client = loadClient();

  override handleError(error: unknown): void {
    super.handleError(error);
    // The API has its own logs, and the URL in this error can hold a searched name.
    if (error instanceof HttpErrorResponse) {
      return;
    }
    const path = window.location.pathname;
    void this.client.then((client) => {
      client?.recordPageView(path);
      client?.recordError(error);
    });
  }
}
