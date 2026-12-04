import { TestBed } from '@angular/core/testing';
import { MAT_DATE_LOCALE } from '@angular/material/core';
import { DayDateAdapter, fromDay, toDay } from './day-date-adapter';

describe('DayDateAdapter', () => {
  function createAdapter(): DayDateAdapter {
    TestBed.configureTestingModule({
      providers: [DayDateAdapter, { provide: MAT_DATE_LOCALE, useValue: 'vi-VN' }],
    });
    return TestBed.inject(DayDateAdapter);
  }

  it('reads and shows dates as dd/MM/yyyy', () => {
    const adapter = createAdapter();
    const date = adapter.parse('01/03/2027');
    expect(date).toEqual(new Date(2027, 2, 1));
    expect(
      adapter.format(new Date(2027, 2, 1), { year: 'numeric', month: 'numeric', day: 'numeric' }),
    ).toBe('01/03/2027');
  });

  it.each(['31/02/2027', '2027-03-01', '1/13/2027'])('refuses %s', (value) => {
    const adapter = createAdapter();
    expect(adapter.isValid(adapter.parse(value) ?? new Date(NaN))).toBe(false);
  });

  it('turns a picked date into the API day and back, without a time zone shift', () => {
    expect(toDay(new Date(2027, 5, 30))).toBe('2027-06-30');
    expect(fromDay('2027-06-30')).toEqual(new Date(2027, 5, 30));
  });
});
