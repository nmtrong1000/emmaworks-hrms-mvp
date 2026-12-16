import {
  calculateCarryOver,
  calculateEntitlement,
  calculateEntitlementUntil,
  findBalanceRuleProblem,
  readBalanceRule,
} from './entitlement';

// Half days: 1 day a month, 14 days for men, 16.5 for women, up to 6 days carried over.
const POLICY = {
  halfDaysPerMonth: 2,
  carryOverCapHalfDays: 12,
  yearlyRules: [
    { gender: 'MALE' as const, minServiceYears: 1, yearlyHalfDays: 28 },
    { gender: 'FEMALE' as const, minServiceYears: 1, yearlyHalfDays: 33 },
  ],
};

const RULE = {
  daysPerMonth: '1',
  carryOverCap: '6',
  yearlyRules: [
    { gender: 'MALE' as const, minServiceYears: 1, yearlyDays: '14' },
    { gender: 'FEMALE' as const, minServiceYears: 1, yearlyDays: '16.5' },
  ],
};

function male(officialStartDate: string) {
  return { gender: 'MALE' as const, officialStartDate };
}

function female(officialStartDate: string) {
  return { gender: 'FEMALE' as const, officialStartDate };
}

describe('AC-7.02 the entitlement follows the official start and gender', () => {
  describe('given the rule of 1 day a month, 14 days a year for men and 16.5 for women', () => {
    it.each([
      ['August to December', 'MALE', '2027-07-15', 2027, 10],
      ['the month of a start on its first day', 'MALE', '2027-07-01', 2027, 12],
      ['the yearly days for women after 1 full year', 'FEMALE', '2024-03-01', 2027, 33],
      ['1 January of last year as 1 full year', 'MALE', '2026-01-01', 2027, 28],
      ['nothing for a year before the start', 'MALE', '2027-07-15', 2026, 0],
    ] as const)(
      'when the entitlement counts %s (%s from %s, in %i), then it gives %i halves',
      (_case, gender, officialStartDate, year, halfDays) => {
        const result = calculateEntitlement({ gender, officialStartDate }, year, POLICY);

        expect(result).toBe(halfDays);
      },
    );

    it.each([
      ['no official start', { gender: 'MALE' as const, officialStartDate: null }],
      ['no gender, which the rules need', { gender: null, officialStartDate: '2025-01-01' }],
    ])('when the profile has %s, then the entitlement is not calculated', (_case, basis) => {
      const result = calculateEntitlement(basis, 2027, POLICY);

      expect(result).toBeNull();
    });

    it.each([
      ['January to March', '2027-04-20', 7],
      ['January to April, 4.67 days rounded down to 4.5', '2027-04-30', 9],
    ])(
      'when a man with 1 full year resigns, then he gets the yearly days for %s',
      (_case, lastWorkingDay, halfDays) => {
        const result = calculateEntitlementUntil(male('2024-05-01'), lastWorkingDay, POLICY);

        expect(result).toBe(halfDays);
      },
    );

    it.each([
      ['after 3 full months', '2027-11-10', 6],
      ['before his first full month', '2027-08-20', 0],
    ])(
      'when a man under 1 year resigns %s, then he gets 1 day for each full month worked',
      (_case, lastWorkingDay, halfDays) => {
        const result = calculateEntitlementUntil(male('2027-07-15'), lastWorkingDay, POLICY);

        expect(result).toBe(halfDays);
      },
    );
  });
});

describe('AC-7.03 on 1 January the entitlement is recalculated and unused days carry over', () => {
  describe('given the rule of 1 day a month, 14 days a year for men and 16.5 for women', () => {
    it.each([
      [2028, 24],
      [2029, 28],
    ])(
      'when %i is calculated for a man starting on 2027-07-15, then it gives %i halves',
      (year, halfDays) => {
        const result = calculateEntitlement(male('2027-07-15'), year, POLICY);

        expect(result).toBe(halfDays);
      },
    );

    it.each([
      [6, 6],
      [20, 12],
      [-3, 0],
    ])('when %i halves are unused, then %i carry over', (unused, carried) => {
      const result = calculateCarryOver(unused, 12);

      expect(result).toBe(carried);
    });
  });
});

describe('calculateEntitlement', () => {
  describe('given steps from 5 years of 15 days for everyone and 17.5 for women', () => {
    const steps = {
      ...POLICY,
      yearlyRules: [
        ...POLICY.yearlyRules,
        { gender: null, minServiceYears: 5, yearlyHalfDays: 30 },
        { gender: 'FEMALE' as const, minServiceYears: 5, yearlyHalfDays: 35 },
      ],
    };

    it.each([
      ['a man with 4 full years', 28, male('2022-01-02'), 2027],
      ['a man with 5 full years', 30, male('2022-01-02'), 2028],
      ['a woman with 5 full years, by the rule for her gender', 35, female('2022-01-01'), 2027],
    ])(
      'when %s is calculated, then the highest step reached gives %i halves',
      (_case, halfDays, basis, year) => {
        const result = calculateEntitlement(basis, year, steps);

        expect(result).toBe(halfDays);
      },
    );

    it.each([
      ['a woman', 'FEMALE' as const],
      ['a profile with no gender', null],
    ])(
      'when %s is calculated under a rule for everyone, then the rule applies',
      (_case, gender) => {
        const everyone = {
          ...POLICY,
          yearlyRules: [{ gender: null, minServiceYears: 1, yearlyHalfDays: 30 }],
        };

        const result = calculateEntitlement(
          { gender, officialStartDate: '2024-03-01' },
          2027,
          everyone,
        );

        expect(result).toBe(30);
      },
    );
  });
});

describe('findBalanceRuleProblem', () => {
  describe('given a rule needs days above 0, a step from 1 year for each gender, and no two alike steps', () => {
    it.each([
      ['a step for each gender from 1 year', RULE],
      [
        'steps for everyone from 1 and 5 years',
        {
          ...RULE,
          yearlyRules: [
            { gender: null, minServiceYears: 1, yearlyDays: '15' },
            { gender: null, minServiceYears: 5, yearlyDays: '16' },
          ],
        },
      ],
    ])('when the rule has %s, then it is accepted', (_case, rule) => {
      const problem = findBalanceRuleProblem(rule);

      expect(problem).toBeNull();
    });

    it.each([
      ['a gender without a step from 1 year', { ...RULE, yearlyRules: [RULE.yearlyRules[0]] }],
      [
        'two steps with the same gender and service',
        {
          ...RULE,
          yearlyRules: [
            ...RULE.yearlyRules,
            { gender: 'MALE' as const, minServiceYears: 1, yearlyDays: '15' },
          ],
        },
      ],
      ['0 days a month', { ...RULE, daysPerMonth: '0' }],
      [
        '0 days a year',
        { ...RULE, yearlyRules: [{ gender: null, minServiceYears: 1, yearlyDays: '0' }] },
      ],
    ])('when the rule has %s, then it is refused', (_case, rule) => {
      const problem = findBalanceRuleProblem(rule);

      expect(problem).not.toBeNull();
    });
  });
});

describe('readBalanceRule', () => {
  describe('given 1 day a month, a carry-over cap of 6 days, 14 days for men and 16.5 for women', () => {
    it('when a stored rule is read, then it comes back as it is', () => {
      const rule = readBalanceRule(RULE);

      expect(rule).toEqual(RULE);
    });

    it('when a type has no balance, then the rule is null', () => {
      const rule = readBalanceRule(null);

      expect(rule).toBeNull();
    });

    it.each([
      ['an unknown gender', { ...RULE, yearlyRules: [{ gender: 'OTHER' }] }],
      ['a number where text is stored', { daysPerMonth: 1 }],
    ])('when the stored rule has %s, then reading it throws', (_case, value) => {
      const read = () => readBalanceRule(value);

      expect(read).toThrow();
    });
  });
});
