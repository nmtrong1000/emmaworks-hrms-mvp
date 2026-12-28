import { formatDate, formatMoney, formatMoneyWords } from './format';

describe('formatDate', () => {
  describe('given a day as stored', () => {
    it('when it is a real day, then it reads dd/mm/yyyy', () => {
      expect(formatDate('2027-07-01')).toBe('01/07/2027');
    });

    it.each([
      ['2027-02-30', 'FORMAT_IMPOSSIBLE_DATE'],
      ['01/07/2027', 'FORMAT_BAD_DATE'],
    ])('when it is %s, then it is refused as %s', (day, reason) => {
      expect(() => formatDate(day)).toThrow(reason);
    });
  });
});

describe('formatMoney', () => {
  describe('given an amount in VND', () => {
    it.each([
      [0, '0'],
      [730000, '730.000'],
      [12000000, '12.000.000'],
    ])('when it is %d, then it reads %s', (amount, text) => {
      expect(formatMoney(amount)).toBe(text);
    });

    it.each([-1, 1.5, NaN])('when it is %d, then it is refused', (amount) => {
      expect(() => formatMoney(amount)).toThrow('FORMAT_BAD_MONEY');
    });
  });
});

describe('formatMoneyWords', () => {
  describe('given an amount in VND', () => {
    it.each([
      [12000000, 'Mười hai triệu đồng'],
      [15505000, 'Mười lăm triệu năm trăm lẻ năm nghìn đồng'],
      [21000000, 'Hai mươi mốt triệu đồng'],
      [1000000000, 'Một tỉ đồng'],
    ])('when it is %d, then it reads “%s”', (amount, text) => {
      expect(formatMoneyWords(amount)).toBe(text);
    });
  });
});
