import { FormControl } from '@angular/forms';
import {
  findBracketOutOfOrder,
  formatRate,
  readRate,
  sumRates,
  validateAmountOrZero,
  validateRate,
} from './rate-set';

describe('AC-16.03 HR types a rate', () => {
  describe('given the field of a rate', () => {
    it.each([
      ['17,5', true],
      ['17.25', true],
      ['0', true],
      ['100', true],
      ['100,5', false],
      ['17,255', false],
      ['-1', false],
      ['abc', false],
    ])('when HR types %s, then valid is %s', (text, isValid) => {
      expect(new FormControl(text, validateRate).valid).toBe(isValid);
    });

    it('when HR types a comma, then it is read as a point', () => {
      expect(readRate(' 17,5 ')).toBe('17.5');
    });
  });

  describe('given the rates of 2027', () => {
    it.each([
      [['8', '1.5', '1'], 10.5],
      [['17.3', '3', '1'], 21.3],
    ])('when %j are added, then it is %s without a rounding error', (rates, sum) => {
      expect(sumRates(rates)).toBe(sum);
    });

    it.each([
      ['vi', '17,5%'],
      ['en', '17.5%'],
    ] as const)('when 17.5 is shown in %s, then it is %s', (language, text) => {
      expect(formatRate('17.5', language)).toBe(text);
    });
  });
});

describe('AC-16.03 HR types an amount of a set', () => {
  describe('given an amount that may be 0', () => {
    it.each([
      ['0', true],
      ['50.600.000', true],
      ['-5', false],
      ['5tr', false],
    ])('when HR types %s, then valid is %s', (text, isValid) => {
      expect(new FormControl(text, validateAmountOrZero).valid).toBe(isValid);
    });
  });
});

describe('AC-16.03 HR types the tax brackets', () => {
  describe('given the upper ends of the brackets but the last', () => {
    it.each([
      [['10000000', '30.000.000'], -1],
      [['10000000', '10.000.000'], 1],
      [['0', '10000000'], 0],
      [[], -1],
    ])('when they are %j, then the wrong one is %s', (upTos, index) => {
      expect(findBracketOutOfOrder(upTos)).toBe(index);
    });
  });
});
