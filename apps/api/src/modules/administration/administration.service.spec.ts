import { generateTemporaryPassword } from './administration.service';

describe('generateTemporaryPassword', () => {
  describe('given the rule of 12 letters and digits with upper case, lower case and a number', () => {
    it('when 200 passwords are made, then each has 12 letters and digits with upper case, lower case and a number', () => {
      const passwords = Array.from({ length: 200 }, () => generateTemporaryPassword());

      for (const password of passwords) {
        expect(password).toMatch(/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)[A-Za-z\d]{12}$/);
      }
    });

    it('when two passwords are made, then they differ', () => {
      const first = generateTemporaryPassword();
      const second = generateTemporaryPassword();

      expect(first).not.toBe(second);
    });
  });
});
