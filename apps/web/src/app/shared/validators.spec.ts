import { FormControl } from '@angular/forms';
import { readAmount } from '@app/core/i18n/money';
import { email, requiredText, validateAmount } from './validators';

describe('email', () => {
  describe('given the email rule of the API: a dot in the domain and none before @', () => {
    it.each(['an@emmaworks.store', "o'brien@mail.example.com", ''])(
      'when the value is "%s", then it is accepted',
      (value) => {
        const errors = email(new FormControl(value));

        expect(errors).toBeNull();
      },
    );

    it.each(['an@emmaworks', 'an@localhost', 'an.@x.com', 'an'])(
      'when the value is "%s", then it is refused as the API does',
      (value) => {
        const errors = email(new FormControl(value));

        expect(errors).toEqual({ email: true });
      },
    );
  });
});

describe('requiredText', () => {
  describe('given a text the API trims', () => {
    it.each([
      ['', { required: true }],
      ['  ', { required: true }],
      [' 0101234567 ', null],
    ])('when the value is "%s", then the error is %j', (value, error) => {
      expect(requiredText(new FormControl(value))).toEqual(error);
    });
  });
});

describe('AC-14.01 HR types an amount', () => {
  describe('given the amount field', () => {
    it('when HR writes separators, then they are left out', () => {
      expect(readAmount('12.000 000')).toBe('12000000');
    });

    it.each([
      ['12,000,000', true],
      ['0', false],
      ['-5', false],
      ['12tr', false],
      ['1000000000000', false],
    ])('when HR types %s, then valid is %s', (text, isValid) => {
      expect(new FormControl(text, validateAmount).valid).toBe(isValid);
    });
  });
});
