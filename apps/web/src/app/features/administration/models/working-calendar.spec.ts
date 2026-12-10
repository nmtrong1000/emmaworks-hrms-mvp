import { countDays } from './working-calendar';

describe('countDays', () => {
  it('counts both ends of an entry', () => {
    expect(countDays({ startDate: '2026-09-02', endDate: '2026-09-02' })).toBe(1);
    expect(countDays({ startDate: '2026-02-16', endDate: '2026-02-20' })).toBe(5);
    expect(countDays({ startDate: '2028-02-28', endDate: '2028-03-01' })).toBe(3);
  });
});
