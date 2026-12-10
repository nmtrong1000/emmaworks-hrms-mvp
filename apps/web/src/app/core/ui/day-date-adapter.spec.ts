import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { TranslateService, provideTranslateService } from '@ngx-translate/core';
import { DayDateAdapter, fromDay, toDay } from './day-date-adapter';

describe('DayDateAdapter', () => {
  function createAdapter(): DayDateAdapter {
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        DayDateAdapter,
        { provide: MAT_DATE_LOCALE, useValue: 'vi-VN' },
      ],
    });
    return TestBed.inject(DayDateAdapter);
  }

  it('reads and shows dates as yyyy-MM-dd (ADR 0016)', () => {
    const adapter = createAdapter();
    const date = adapter.parse('2027-03-01');
    expect(date).toEqual(new Date(2027, 2, 1));
    expect(
      adapter.format(new Date(2027, 2, 1), { year: 'numeric', month: 'numeric', day: 'numeric' }),
    ).toBe('2027-03-01');
  });

  it.each(['2027-02-31', '01/03/2027', '2027-13-01'])('refuses %s', (value) => {
    const adapter = createAdapter();
    expect(adapter.isValid(adapter.parse(value) ?? new Date(NaN))).toBe(false);
  });

  it('names the months in the UI language', () => {
    const adapter = createAdapter();
    const translate = TestBed.inject(TranslateService);
    translate.use('en');
    expect(adapter.getMonthNames('long')[0]).toBe('January');
    translate.use('vi');
    expect(adapter.getMonthNames('long')[0]).toMatch(/^tháng 1$/i);
  });

  it('turns a picked date into the API day and back, without a time zone shift', () => {
    expect(toDay(new Date(2027, 5, 30))).toBe('2027-06-30');
    expect(fromDay('2027-06-30')).toEqual(new Date(2027, 5, 30));
  });
});
