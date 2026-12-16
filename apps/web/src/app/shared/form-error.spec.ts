import { FormControl, FormGroup } from '@angular/forms';
import { ApiError } from '@app/core/api/api-error';
import { markServerErrors } from './form-error';

describe('markServerErrors', () => {
  let form: FormGroup;

  beforeEach(() => {
    form = new FormGroup({
      workEmail: new FormControl('an@emmaworks.store'),
      phone: new FormControl(''),
      identityBank: new FormGroup({ nationalIdNumber: new FormControl('001195012345') }),
    });
  });

  describe('given a form with the work email, the phone and a nested national ID', () => {
    it('when the API refuses some fields, then they are marked with the message of the rule, also in a nested group', () => {
      const error = new ApiError('VALIDATION_FAILED', 400, [
        { field: 'workEmail', code: 'isEmail' },
        { field: 'nationalIdNumber', code: 'matches' },
        { field: 'unknown', code: 'isIn' },
      ]);

      const fields = markServerErrors(error, form);

      expect(fields).toEqual(['workEmail', 'nationalIdNumber']);
      expect(form.get('workEmail')?.getError('server')).toBe('validation.email');
      expect(form.get('workEmail')?.touched).toBe(true);
      expect(form.get('identityBank.nationalIdNumber')?.getError('server')).toBe(
        'validation.invalid',
      );
      expect(form.get('phone')?.valid).toBe(true);
    });

    it('when the API refuses the national ID, then it is marked with the message of that error', () => {
      const error = new ApiError('EMPLOYEES_NATIONAL_ID_MISMATCH', 422);

      const fields = markServerErrors(error, form);

      expect(fields).toEqual(['nationalIdNumber']);
      expect(form.get('identityBank.nationalIdNumber')?.getError('server')).toBe(
        'errors.EMPLOYEES_NATIONAL_ID_MISMATCH',
      );
    });

    it.each([
      ['an API conflict', new ApiError('CONFLICT', 409)],
      ['an error that is not from the API', new Error('x')],
    ])('when the error is %s, then nothing is marked', (_case, error) => {
      const fields = markServerErrors(error, form);

      expect(fields).toEqual([]);
    });
  });

  describe('given the API marked the work email', () => {
    beforeEach(() => {
      markServerErrors(
        new ApiError('VALIDATION_FAILED', 400, [{ field: 'workEmail', code: 'isEmail' }]),
        form,
      );
    });

    it('when it is edited, then the mark clears', () => {
      form.get('workEmail')?.setValue('binh@emmaworks.store');

      expect(form.get('workEmail')?.valid).toBe(true);
    });
  });
});
