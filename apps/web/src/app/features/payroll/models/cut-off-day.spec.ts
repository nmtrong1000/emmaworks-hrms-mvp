import { type CutOffDay, findCutOffDay, listReplacedMonths } from './cut-off-day';

const CUT_OFFS: readonly CutOffDay[] = [
  { id: '3', fromMonth: '2027-09', cutOffDay: 20 },
  { id: '2', fromMonth: '2027-06', cutOffDay: null },
  { id: '1', fromMonth: '2027-01', cutOffDay: 25 },
];

describe('AC-16.01 the cut-off day of a period', () => {
  describe('given day 25 from January, the end of the month from June and day 20 from September', () => {
    it.each([
      ['2026-12', null],
      ['2027-01', 25],
      ['2027-05', 25],
      ['2027-06', null],
      ['2027-10', 20],
    ])('when the period is %s, then it is %s', (month, expected) => {
      expect(findCutOffDay(CUT_OFFS, month)).toBe(expected);
    });

    it('when HR changes it from April, then the changes of June and September are replaced', () => {
      expect(listReplacedMonths(CUT_OFFS, '2027-04')).toEqual(['2027-06', '2027-09']);
    });
  });
});
