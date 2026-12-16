import { getInitials } from './avatar';

describe('getInitials', () => {
  describe('given initials from the last two words of a name, or of an email before @', () => {
    it.each([
      ['Nguyễn Văn An', 'VA'],
      ['An', 'A'],
      ['tran.chi@emmaworks.store', 'TC'],
      ['hr@emmaworks.test', 'H'],
    ])('when the name is %s, then the initials are %s', (name, initials) => {
      const result = getInitials(name);

      expect(result).toBe(initials);
    });
  });
});
