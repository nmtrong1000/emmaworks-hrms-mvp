import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { ModuleTranslationLoader } from './translation-loader';

describe('ModuleTranslationLoader', () => {
  describe('given the loader fetches the files over HTTP', () => {
    let loader: ModuleTranslationLoader;
    let http: HttpTestingController;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [provideHttpClient(), provideHttpClientTesting(), ModuleTranslationLoader],
      });
      loader = TestBed.inject(ModuleTranslationLoader);
      http = TestBed.inject(HttpTestingController);
    });

    it('when a language is loaded, then every module file of it is fetched and merged', async () => {
      const result = firstValueFrom(loader.getTranslation('en'));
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
      http.expectOne('/assets/i18n/en/payroll.json').flush({ payroll: {} });

      await expect(result).resolves.toEqual({
        common: { appName: 'Emmaworks' },
        shell: {},
        login: {},
        dashboard: { page: { greeting: 'Hello' } },
        employees: {},
        attendance: {},
        leave: {},
        administration: {},
        payroll: {},
      });
    });
  });
});
