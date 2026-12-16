import { SingleBraceParser } from './single-brace-parser';

describe('SingleBraceParser', () => {
  describe('given a text with {days} in single braces', () => {
    let parser: SingleBraceParser;

    beforeEach(() => {
      parser = new SingleBraceParser();
    });

    it('when days is 3, then the text reads 3 in its place', () => {
      const text = parser.interpolate('Còn {days} ngày phép', { days: 3 });

      expect(text).toBe('Còn 3 ngày phép');
    });
  });
});
