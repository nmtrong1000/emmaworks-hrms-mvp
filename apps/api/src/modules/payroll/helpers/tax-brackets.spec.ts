import { areBracketsInOrder, formatTaxBrackets, readTaxBrackets } from './tax-brackets';

describe('areBracketsInOrder', () => {
  describe('given brackets that differ only in their upper ends', () => {
    it.each([
      ['one open bracket', [null], true],
      ['limits that rise', ['10', '9000', null], true],
      ['no open bracket at the end', ['10'], false],
      ['an open bracket before the end', [null, null], false],
      ['equal limits', ['10', '10', null], false],
      ['a first limit of 0', ['0', null], false],
    ])('when there is %s (%j), then the result is %s', (_case, limits, expected) => {
      const brackets = limits.map((upTo) => ({ upTo, rate: '5' }));

      expect(areBracketsInOrder(brackets)).toBe(expected);
    });
  });
});

describe('readTaxBrackets', () => {
  describe('given a stored value that is not a list of brackets', () => {
    it.each([[[{ upTo: 5, rate: '5' }]], [null]])('when %j is read, then it throws', (stored) => {
      expect(() => readTaxBrackets(stored)).toThrow('Stored tax brackets are malformed');
    });
  });
});

describe('formatTaxBrackets', () => {
  describe('given 5% up to 10,000,000 and 35% above', () => {
    it('when they are formatted, then both are in one text', () => {
      const text = formatTaxBrackets([
        { upTo: '10000000', rate: '5' },
        { upTo: null, rate: '35' },
      ]);

      expect(text).toBe('10000000: 5%; ∞: 35%');
    });
  });
});
