import { getDayPart } from './leave-period';

describe('AC-7.10 HR sees which half of a day an employee is on leave', () => {
  describe('given leave from Friday afternoon to Monday morning', () => {
    const period = {
      startDate: '2027-09-10',
      startHalf: 'AFTERNOON' as const,
      endDate: '2027-09-13',
      endHalf: 'MORNING' as const,
    };

    it.each([
      ['the first day', '2027-09-10', 'AFTERNOON'],
      ['the last day', '2027-09-13', 'MORNING'],
      ['a day between', '2027-09-11', 'FULL_DAY'],
      ['a day after', '2027-09-14', null],
    ])('when HR looks at %s, then the part is %s', (_case, day, part) => {
      const result = getDayPart(period, day);

      expect(result).toBe(part);
    });
  });
});
