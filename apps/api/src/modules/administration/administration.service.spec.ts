import { generateTemporaryPassword } from './administration.service';

describe('generateTemporaryPassword', () => {
  it('meets the password policy: 12 characters with upper case, lower case and a number (NFR-15)', () => {
    for (let index = 0; index < 200; index += 1) {
      expect(generateTemporaryPassword()).toMatch(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)[A-Za-z\d]{12}$/);
    }
  });

  it('gives a different password each time', () => {
    expect(generateTemporaryPassword()).not.toBe(generateTemporaryPassword());
  });
});
