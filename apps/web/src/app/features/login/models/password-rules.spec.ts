import { FormControl, FormGroup } from '@angular/forms';
import { passwordRules, passwordsMatch } from './password-rules';

describe('passwordRules', () => {
  it.each(['Abc12345', 'Xyzxyz1a', 'Mật khẩu1'])('AC-2.02 accepts %s', (password) => {
    expect(passwordRules(new FormControl(password))).toBeNull();
  });

  it.each(['abc12345', 'ABC12345', 'Abcdefgh', 'Abc1234'])('AC-2.02 refuses %s', (password) => {
    expect(passwordRules(new FormControl(password))).toEqual({ passwordRules: true });
  });
});

describe('passwordsMatch', () => {
  const createGroup = (password: string, confirmPassword: string) =>
    new FormGroup({
      password: new FormControl(password),
      confirmPassword: new FormControl(confirmPassword),
    });

  it('accepts two equal passwords', () => {
    expect(passwordsMatch(createGroup('Abc12345', 'Abc12345'))).toBeNull();
  });

  it('refuses two different passwords', () => {
    expect(passwordsMatch(createGroup('Abc12345', 'Abc12346'))).toEqual({ passwordMismatch: true });
  });
});
