import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateLoader, provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { provideDateFormat } from '@app/core/i18n/date-format';
import { DashboardPage } from './dashboard-page';

const TRANSLATIONS = {
  dashboard: {
    page: { greeting: 'Hello' },
    status: {
      title: 'System status',
      api: 'API',
      database: 'Database',
      databaseTime: 'Database time',
      checking: 'Checking…',
    },
  },
  enums: { HealthStatus: { UP: 'Up', DOWN: 'Unreachable' } },
};

interface Rendered {
  readonly fixture: ComponentFixture<DashboardPage>;
  readonly element: HTMLElement;
  readonly http: HttpTestingController;
}

async function render(): Promise<Rendered> {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideDateFormat(),
      provideTranslateService({
        loader: { provide: TranslateLoader, useValue: { getTranslation: () => of(TRANSLATIONS) } },
        lang: 'en',
      }),
    ],
  });
  const fixture = TestBed.createComponent(DashboardPage);
  await fixture.whenStable();
  return {
    fixture,
    element: fixture.nativeElement as HTMLElement,
    http: TestBed.inject(HttpTestingController),
  };
}

function getRowValue(element: HTMLElement, label: string): string | undefined {
  const term = Array.from(element.querySelectorAll('dt')).find(
    (item) => item.textContent.trim() === label,
  );
  return term?.nextElementSibling?.textContent.trim();
}

describe('DashboardPage', () => {
  it('shows Hello and checks the status while the API answers', async () => {
    const { element, http } = await render();

    expect(element.querySelector('h1')?.textContent).toContain('Hello');
    expect(getRowValue(element, 'API')).toBe('Checking…');
    http.expectOne('http://localhost:3000/health');
  });

  it('shows the API and the database as up, with the database time in Asia/Ho_Chi_Minh', async () => {
    const { fixture, element, http } = await render();

    http.expectOne('http://localhost:3000/health').flush({
      data: { status: 'UP', database: { status: 'UP', serverTime: '2026-12-31T17:30:05.000Z' } },
      meta: { requestId: 'req-1' },
    });
    await fixture.whenStable();

    expect(getRowValue(element, 'API')).toBe('Up');
    expect(getRowValue(element, 'Database')).toBe('Up');
    // 17:30 UTC on 31 December is 00:30 on 1 January in Vietnam.
    expect(getRowValue(element, 'Database time')).toBe('2027-01-01 00:30:05');
  });

  it('shows the database as unreachable when the health route says so', async () => {
    const { fixture, element, http } = await render();

    http.expectOne('http://localhost:3000/health').flush({
      data: { status: 'UP', database: { status: 'DOWN', serverTime: null } },
      meta: { requestId: 'req-1' },
    });
    await fixture.whenStable();

    expect(getRowValue(element, 'API')).toBe('Up');
    expect(getRowValue(element, 'Database')).toBe('Unreachable');
    expect(getRowValue(element, 'Database time')).toBeUndefined();
  });

  it('shows the API and the database as unreachable when the API does not answer', async () => {
    const { fixture, element, http } = await render();

    http
      .expectOne('http://localhost:3000/health')
      .error(new ProgressEvent('error'), { status: 0, statusText: 'Unknown Error' });
    await fixture.whenStable();

    expect(getRowValue(element, 'API')).toBe('Unreachable');
    expect(getRowValue(element, 'Database')).toBe('Unreachable');
  });
});
