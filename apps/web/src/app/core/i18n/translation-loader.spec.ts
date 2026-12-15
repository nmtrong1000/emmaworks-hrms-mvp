import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ModuleTranslationLoader } from './translation-loader';

describe('ModuleTranslationLoader', () => {
  it('loads every module file of a language and merges them', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), ModuleTranslationLoader],
    });
    const http = TestBed.inject(HttpTestingController);
    const result = firstValueFrom(TestBed.inject(ModuleTranslationLoader).getTranslation('en'));

    http.expectOne('/assets/i18n/en/common.json').flush({ common: { appName: 'Emmaworks' } });
    http.expectOne('/assets/i18n/en/shell.json').flush({ shell: {} });
    http.expectOne('/assets/i18n/en/login.json').flush({ login: {} });
    http.expectOne('/assets/i18n/en/dashboard.json').flush({
      dashboard: { page: { greeting: 'Hello' } },
    });
    http.expectOne('/assets/i18n/en/employees.json').flush({ employees: {} });
    http.expectOne('/assets/i18n/en/attendance.json').flush({ attendance: {} });
    http.expectOne('/assets/i18n/en/leave.json').flush({ leave: {} });
    http.expectOne('/assets/i18n/en/administration.json').flush({ administration: {} });

    await expect(result).resolves.toEqual({
      common: { appName: 'Emmaworks' },
      shell: {},
      login: {},
      dashboard: { page: { greeting: 'Hello' } },
      employees: {},
      attendance: {},
      leave: {},
      administration: {},
    });
  });
});
