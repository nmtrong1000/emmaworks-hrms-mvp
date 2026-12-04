import { getInitials } from './avatar';

describe('getInitials', () => {
  it.each([
    ['Nguyễn Văn An', 'VA'],
    ['An', 'A'],
    ['tran.chi@emmaworks.store', 'TC'],
    ['hr@emmaworks.test', 'H'],
  ])('%s gives %s', (name, initials) => {
    expect(getInitials(name)).toBe(initials);
  });
});
