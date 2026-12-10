import { getCompanyToday } from './date-format';

describe('getCompanyToday', () => {
  it('reads the day in Asia/Ho_Chi_Minh, not in the browser time zone', () => {
    expect(getCompanyToday(new Date('2026-12-09T16:59:59Z'))).toBe('2026-12-09');
    expect(getCompanyToday(new Date('2026-12-09T17:00:00Z'))).toBe('2026-12-10');
  });
});
