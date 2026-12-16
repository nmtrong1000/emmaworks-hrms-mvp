import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { DayDateAdapter, fromDay, toDay } from './day-date-adapter';

describe('DayDateAdapter', () => {
  let adapter: DayDateAdapter;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        DayDateAdapter,
        { provide: MAT_DATE_LOCALE, useValue: 'vi-VN' },
      ],
    });
    adapter = TestBed.inject(DayDateAdapter);
  });

  describe('given the adapter in the vi-VN locale', () => {
    it('when 2027-03-01 is read, then it is 1 March 2027', () => {
      const date = adapter.parse('2027-03-01');

      expect(date).toEqual(new Date(2027, 2, 1));
    });

    it('when 1 March 2027 is shown, then it reads 2027-03-01', () => {
      const format = { year: 'numeric', month: 'numeric', day: 'numeric' } as const;

      const text = adapter.format(new Date(2027, 2, 1), format);

      expect(text).toBe('2027-03-01');
    });

    it.each(['2027-02-31', '01/03/2027', '2027-13-01'])(
      'when %s is read, then it is refused',
      (value) => {
        const date = adapter.parse(value) ?? new Date(NaN);

        expect(adapter.isValid(date)).toBe(false);
      },
    );

    it.each([
      ['en', /^January$/],
      ['vi', /^tháng 1$/i],
    ])('when the UI language is %s, then the months are named in it', (language, january) => {
      TestBed.inject(TranslateService).use(language);

      const names = adapter.getMonthNames('long');

      expect(names[0]).toMatch(january);
    });
  });
});

describe('toDay', () => {
  describe('given the browser runs in any time zone', () => {
    it('when a date is picked, then it is the API day without a time zone shift', () => {
      const day = toDay(new Date(2027, 5, 30));

      expect(day).toBe('2027-06-30');
    });
  });
});

describe('fromDay', () => {
  describe('given the browser runs in any time zone', () => {
    it('when an API day is read, then it is a local date without a time zone shift', () => {
      const date = fromDay('2027-06-30');

      expect(date).toEqual(new Date(2027, 5, 30));
    });
  });
});
