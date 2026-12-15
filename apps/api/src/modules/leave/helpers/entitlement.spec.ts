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

describe('calculateEntitlement', () => {
  it('AC-7.02: a start in mid-July counts August to December, 5 days', () => {
    const an = { gender: 'MALE' as const, officialStartDate: '2027-07-15' };
    expect(calculateEntitlement(an, 2027, POLICY)).toBe(10);
  });

  it('counts the month of a start on its first day', () => {
    const an = { gender: 'MALE' as const, officialStartDate: '2027-07-01' };
    expect(calculateEntitlement(an, 2027, POLICY)).toBe(12);
  });

  it('AC-7.03: under 1 year of service on 1 January, 1 day for each month of the year', () => {
    const an = { gender: 'MALE' as const, officialStartDate: '2027-07-15' };
    expect(calculateEntitlement(an, 2028, POLICY)).toBe(24);
    expect(calculateEntitlement(an, 2029, POLICY)).toBe(28);
  });

  it('AC-7.02: from 1 full year, the yearly days of the gender', () => {
    const mai = { gender: 'FEMALE' as const, officialStartDate: '2024-03-01' };
    expect(calculateEntitlement(mai, 2027, POLICY)).toBe(33);
  });

  it('counts a start on 1 January of last year as 1 full year', () => {
    const binh = { gender: 'MALE' as const, officialStartDate: '2026-01-01' };
    expect(calculateEntitlement(binh, 2027, POLICY)).toBe(28);
  });

  it('gives nothing for a year before the official start', () => {
    const an = { gender: 'MALE' as const, officialStartDate: '2027-07-15' };
    expect(calculateEntitlement(an, 2026, POLICY)).toBe(0);
  });

  it('takes the highest service step reached on 1 January', () => {
    const policy = {
      ...POLICY,
      yearlyRules: [
        ...POLICY.yearlyRules,
        { gender: null, minServiceYears: 5, yearlyHalfDays: 30 },
        { gender: 'FEMALE' as const, minServiceYears: 5, yearlyHalfDays: 35 },
      ],
    };
    const binh = { gender: 'MALE' as const, officialStartDate: '2022-01-02' };
    // 4 full years on 2027-01-01, 5 on 2028-01-01.
    expect(calculateEntitlement(binh, 2027, policy)).toBe(28);
    expect(calculateEntitlement(binh, 2028, policy)).toBe(30);
    const mai = { gender: 'FEMALE' as const, officialStartDate: '2022-01-01' };
    expect(calculateEntitlement(mai, 2027, policy)).toBe(35);
  });

  it('applies a rule for everyone when the days do not depend on gender', () => {
    const policy = {
      ...POLICY,
      yearlyRules: [{ gender: null, minServiceYears: 1, yearlyHalfDays: 30 }],
    };
    expect(
      calculateEntitlement({ gender: 'FEMALE', officialStartDate: '2024-03-01' }, 2027, policy),
    ).toBe(30);
    expect(
      calculateEntitlement({ gender: null, officialStartDate: '2024-03-01' }, 2027, policy),
    ).toBe(30);
  });

  it('is not calculated without an official start, or without a gender the rules need', () => {
    expect(
      calculateEntitlement({ gender: null, officialStartDate: '2025-01-01' }, 2027, POLICY),
    ).toBeNull();
    expect(
      calculateEntitlement({ gender: 'MALE', officialStartDate: null }, 2027, POLICY),
    ).toBeNull();
  });
});

describe('calculateEntitlementUntil', () => {
  it('AC-7.02: from 1 year of service, the yearly days × full months / 12, rounded down', () => {
    const binh = { gender: 'MALE' as const, officialStartDate: '2024-05-01' };
    // January to March: 14 × 3 / 12 = 3.5.
    expect(calculateEntitlementUntil(binh, '2027-04-20', POLICY)).toBe(7);
    // January to April: 14 × 4 / 12 = 4.67, rounded down to 4.5.
    expect(calculateEntitlementUntil(binh, '2027-04-30', POLICY)).toBe(9);
  });

  it('under 1 year of service, 1 day for each full month worked', () => {
    const an = { gender: 'MALE' as const, officialStartDate: '2027-07-15' };
    // August to October.
    expect(calculateEntitlementUntil(an, '2027-11-10', POLICY)).toBe(6);
  });

  it('gives nothing before the first full month', () => {
    const an = { gender: 'MALE' as const, officialStartDate: '2027-07-15' };
    expect(calculateEntitlementUntil(an, '2027-08-20', POLICY)).toBe(0);
  });
});

describe('calculateCarryOver', () => {
  it('AC-7.03: carries up to the cap and loses the rest', () => {
    expect(calculateCarryOver(6, 12)).toBe(6);
    expect(calculateCarryOver(20, 12)).toBe(12);
  });

  it('carries nothing from a balance below zero', () => {
    expect(calculateCarryOver(-3, 12)).toBe(0);
  });
});

const RULE = {
  daysPerMonth: '1',
  carryOverCap: '6',
  yearlyRules: [
    { gender: 'MALE' as const, minServiceYears: 1, yearlyDays: '14' },
    { gender: 'FEMALE' as const, minServiceYears: 1, yearlyDays: '16.5' },
  ],
};

describe('findBalanceRuleProblem', () => {
  it('accepts a step for each gender, or one for everyone, from 1 year', () => {
    expect(findBalanceRuleProblem(RULE)).toBeNull();
    expect(
      findBalanceRuleProblem({
        ...RULE,
        yearlyRules: [
          { gender: null, minServiceYears: 1, yearlyDays: '15' },
          { gender: null, minServiceYears: 5, yearlyDays: '16' },
        ],
      }),
    ).toBeNull();
  });

  it('refuses a gender without a step from 1 year', () => {
    expect(findBalanceRuleProblem({ ...RULE, yearlyRules: [RULE.yearlyRules[0]] })).not.toBeNull();
  });

  it('refuses two steps with the same gender and service', () => {
    expect(
      findBalanceRuleProblem({
        ...RULE,
        yearlyRules: [
          ...RULE.yearlyRules,
          { gender: 'MALE', minServiceYears: 1, yearlyDays: '15' },
        ],
      }),
    ).not.toBeNull();
  });

  it('refuses 0 days a month or a year', () => {
    expect(findBalanceRuleProblem({ ...RULE, daysPerMonth: '0' })).not.toBeNull();
    expect(
      findBalanceRuleProblem({
        ...RULE,
        yearlyRules: [{ gender: null, minServiceYears: 1, yearlyDays: '0' }],
      }),
    ).not.toBeNull();
  });
});

describe('readBalanceRule', () => {
  it('reads the stored rule, null for a type without a balance', () => {
    expect(readBalanceRule(RULE)).toEqual(RULE);
    expect(readBalanceRule(null)).toBeNull();
  });

  it('throws on a malformed value', () => {
    expect(() => readBalanceRule({ ...RULE, yearlyRules: [{ gender: 'OTHER' }] })).toThrow();
    expect(() => readBalanceRule({ daysPerMonth: 1 })).toThrow();
  });
});
