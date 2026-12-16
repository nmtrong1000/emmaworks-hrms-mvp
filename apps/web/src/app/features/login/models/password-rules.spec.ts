import { FormControl, FormGroup } from '@angular/forms';
import { passwordRules, passwordsMatch } from './password-rules';

describe('AC-2.02 a new password follows the password rules', () => {
  describe('given the rule of 8 characters with upper case, lower case and a number', () => {
    it.each(['Abc12345', 'Xyzxyz1a', 'Mật khẩu1'])(
      'when the password is %s, then it is accepted',
      (password) => {
        const errors = passwordRules(new FormControl(password));

        expect(errors).toBeNull();
      },
    );

    it.each(['abc12345', 'ABC12345', 'Abcdefgh', 'Abc1234'])(
      'when the password is %s, then it is refused',
      (password) => {
        const errors = passwordRules(new FormControl(password));

        expect(errors).toEqual({ passwordRules: true });
      },
    );
  });
});

describe('passwordsMatch', () => {
  describe('given the password Abc12345', () => {
    it.each([
      ['Abc12345', null],
      ['Abc12346', { passwordMismatch: true }],
    ])(
      'when the password Abc12345 is confirmed as %s, then the errors are %j',
      (confirmPassword, errors) => {
        const group = new FormGroup({
          password: new FormControl('Abc12345'),
          confirmPassword: new FormControl(confirmPassword),
        });

        const result = passwordsMatch(group);

        expect(result).toEqual(errors);
      },
    );
  });
});
