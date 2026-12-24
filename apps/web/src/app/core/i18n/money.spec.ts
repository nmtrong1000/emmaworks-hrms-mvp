import { formatMoney } from './money';

describe('formatMoney', () => {
  describe('given an amount in VND', () => {
    it.each([
      ['vi', '1500000', '1.500.000 ₫'],
      ['en', '1500000', '₫1,500,000'],
      ['vi', '500', '500 ₫'],
    ] as const)('when it is shown in %s, then %s is %s', (language, amount, expected) => {
      const text = formatMoney(amount, language);

      expect(text.replace(/\s/g, ' ')).toBe(expected);
    });
  });
});
