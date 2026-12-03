import { SingleBraceParser } from './single-brace-parser';

describe('SingleBraceParser', () => {
  it('fills named parameters written in single braces', () => {
    expect(new SingleBraceParser().interpolate('Còn {days} ngày phép', { days: 3 })).toBe(
      'Còn 3 ngày phép',
    );
  });
});
