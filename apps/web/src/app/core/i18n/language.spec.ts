import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { LANGUAGE_COOKIE, LanguageService } from './language';

function setUp() {
  const translate = { use: jest.fn().mockReturnValue(of({})) };
  TestBed.configureTestingModule({
    providers: [{ provide: TranslateService, useValue: translate }],
  });
  return { language: TestBed.inject(LanguageService), translate };
}

function clearCookie(): void {
  document.cookie = `${LANGUAGE_COOKIE}=; path=/; max-age=0`;
}

describe('LanguageService', () => {
  beforeEach(clearCookie);
  afterEach(clearCookie);

  it('AC-2.08 opens in Vietnamese when no language was chosen', async () => {
    const { language, translate } = setUp();

    await language.restore();

    expect(language.current()).toBe('vi');
    expect(translate.use).toHaveBeenCalledWith('vi');
    expect(document.documentElement.lang).toBe('vi');
  });

  it('AC-2.08 keeps the chosen language in a cookie for the next visit', async () => {
    const { language } = setUp();
    await language.use('en');
    expect(document.cookie).toContain(`${LANGUAGE_COOKIE}=en`);

    TestBed.resetTestingModule();
    const next = setUp();
    await next.language.restore();

    expect(next.language.current()).toBe('en');
  });

  it('ignores a cookie with an unknown language', async () => {
    document.cookie = `${LANGUAGE_COOKIE}=fr; path=/`;
    const { language } = setUp();

    await language.restore();

    expect(language.current()).toBe('vi');
  });
});
