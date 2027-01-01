import { inject } from '@angular/core';
import type { ResolveFn } from '@angular/router';
import { catchError, map, of } from 'rxjs';
import { ApiClient } from '@app/core/api/api-client';
import { getCompanyToday } from '@app/core/i18n/date-format';

/** The month that names the pay period of today; the page itself shows why the API does not answer. */
export const resolveCurrentMonth: ResolveFn<string> = () =>
  inject(ApiClient)
    .get('/payroll/pay-periods/current')
    .pipe(
      map(({ month }) => month),
      catchError(() => of(getCompanyToday().slice(0, 7))),
    );
