import { FormControl } from '@angular/forms';
import { email } from './validators';

describe('email', () => {
  it.each(['an@emmaworks.store', "o'brien@mail.example.com", ''])('accepts "%s"', (value) => {
    expect(email(new FormControl(value))).toBeNull();
  });

  it.each(['an@emmaworks', 'an@localhost', 'an.@x.com', 'an'])(
    'refuses "%s" as the API does',
    (value) => {
      expect(email(new FormControl(value))).toEqual({ email: true });
    },
  );
});
