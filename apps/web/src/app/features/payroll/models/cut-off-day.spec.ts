import {
  type CutOffDay,
  findCutOffDay,
  getPeriodAfter,
  getPeriodBefore,
  listCutOffStates,
  listReplacedMonths,
} from './cut-off-day';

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

    it.each([
      [
        { month: '2027-01', from: '2027-01-01', to: '2027-01-25' },
        { month: '2026-12', from: '2026-12-01', to: '2026-12-31' },
        { month: '2027-02', from: '2027-01-26', to: '2027-02-25' },
      ],
      [
        { month: '2027-06', from: '2027-05-26', to: '2027-06-30' },
        { month: '2027-05', from: '2027-04-26', to: '2027-05-25' },
        { month: '2027-07', from: '2027-07-01', to: '2027-07-31' },
      ],
    ])('when the period is $month, then the ones next to it touch it', (period, before, after) => {
      expect(getPeriodBefore(period, CUT_OFFS)).toEqual(before);
      expect(getPeriodAfter(period, CUT_OFFS)).toEqual(after);
    });

    it('when the period is 2027-07, then January has ended, June counts and September is planned', () => {
      const states = listCutOffStates(CUT_OFFS, '2027-07');

      expect(states.map(({ fromMonth, state }) => [fromMonth, state])).toEqual([
        ['2027-01', 'ENDED'],
        ['2027-06', 'CURRENT'],
        ['2027-09', 'PLANNED'],
      ]);
    });

    it('when HR changes it from April, then the changes of June and September are replaced', () => {
      expect(listReplacedMonths(CUT_OFFS, '2027-04')).toEqual(['2027-06', '2027-09']);
    });
  });
});
