import { formatDays, getTotalDays, toShare } from './leave-balance';

describe('formatDays', () => {
  describe('given the API sends 16.5 days as "16.5"', () => {
    it.each([
      ['vi', '16,5'],
      ['en', '16.5'],
    ] as const)('when 16.5 days are written in %s, then they read %s', (language, text) => {
      const result = formatDays('16.5', language);

      expect(result).toBe(text);
    });
  });
});

describe('the bar of a leave balance', () => {
  it('given 12 days granted and 1.5 carried over, when they are added, then the total is 13.5', () => {
    expect(getTotalDays({ entitledDays: '12', carriedOverDays: '1.5' })).toBe('13.5');
  });

  it('given 2 days too many were taken, when the bar is drawn, then the days left take no room', () => {
    expect(toShare('-2')).toBe(0);
  });
});
