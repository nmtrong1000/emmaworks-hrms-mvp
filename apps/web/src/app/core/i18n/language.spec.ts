import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LANGUAGE_COOKIE, LanguageService } from './language';

function createLanguageService() {
  const translate = { use: jest.fn().mockReturnValue(of({})) };
  TestBed.configureTestingModule({
    providers: [{ provide: TranslateService, useValue: translate }],
  });
  return { language: TestBed.inject(LanguageService), translate };
}

function clearCookie(): void {
  document.cookie = `${LANGUAGE_COOKIE}=; path=/; max-age=0`;
}

beforeEach(clearCookie);
afterEach(clearCookie);

describe('AC-2.08 the app opens in Vietnamese and keeps the chosen language', () => {
  let language: LanguageService;
  let translate: { use: jest.Mock };

  beforeEach(() => {
    ({ language, translate } = createLanguageService());
  });

  describe('given no language was chosen', () => {
    it('when the app opens with no language chosen, then it is in Vietnamese', async () => {
      await language.restore();

      expect(language.current()).toBe('vi');
      expect(translate.use).toHaveBeenCalledWith('vi');
      expect(document.documentElement.lang).toBe('vi');
    });

    it('when English is chosen, then it is kept in a cookie', async () => {
      await language.use('en');

      expect(document.cookie).toContain(`${LANGUAGE_COOKIE}=en`);
    });
  });
  describe('given English was chosen', () => {
    beforeEach(async () => {
      await language.use('en');
      TestBed.resetTestingModule();
      ({ language } = createLanguageService());
    });

    it('when the app opens again, then it is in English', async () => {
      await language.restore();

      expect(language.current()).toBe('en');
    });
  });
});

describe('LanguageService', () => {
  describe('given a cookie with an unknown language', () => {
    let language: LanguageService;

    beforeEach(() => {
      document.cookie = `${LANGUAGE_COOKIE}=fr; path=/`;
      ({ language } = createLanguageService());
    });

    it('when the app opens, then it is in Vietnamese', async () => {
      await language.restore();

      expect(language.current()).toBe('vi');
    });
  });
});
