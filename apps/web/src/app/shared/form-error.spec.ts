import { FormControl, FormGroup } from '@angular/forms';
import { ApiError } from '@app/core/api/api-error';
import { markServerErrors } from './form-error';

function createForm(): FormGroup {
  return new FormGroup({
    workEmail: new FormControl('an@emmaworks.store'),
    phone: new FormControl(''),
    identityBank: new FormGroup({ nationalIdNumber: new FormControl('001195012345') }),
  });
}

describe('markServerErrors', () => {
  it('marks the fields the API refused with the message of the rule, also in a nested group', () => {
    const form = createForm();

    const fields = markServerErrors(
      new ApiError('VALIDATION_FAILED', 400, [
        { field: 'workEmail', code: 'isEmail' },
        { field: 'nationalIdNumber', code: 'matches' },
        { field: 'unknown', code: 'isIn' },
      ]),
      form,
    );

    expect(fields).toEqual(['workEmail', 'nationalIdNumber']);
    expect(form.get('workEmail')?.getError('server')).toBe('validation.email');
    expect(form.get('workEmail')?.touched).toBe(true);
    expect(form.get('identityBank.nationalIdNumber')?.getError('server')).toBe(
      'validation.invalid',
    );
    expect(form.get('phone')?.valid).toBe(true);
  });

  it('marks the national ID with the message of a national ID error of the API', () => {
    const form = createForm();

    expect(markServerErrors(new ApiError('EMPLOYEES_NATIONAL_ID_MISMATCH', 422), form)).toEqual([
      'nationalIdNumber',
    ]);
    expect(form.get('identityBank.nationalIdNumber')?.getError('server')).toBe(
      'errors.EMPLOYEES_NATIONAL_ID_MISMATCH',
    );
  });

  it('clears the mark once the field is edited', () => {
    const form = createForm();
    markServerErrors(
      new ApiError('VALIDATION_FAILED', 400, [{ field: 'workEmail', code: 'isEmail' }]),
      form,
    );

    form.get('workEmail')?.setValue('binh@emmaworks.store');

    expect(form.get('workEmail')?.valid).toBe(true);
  });

  it('marks nothing for other errors', () => {
    expect(markServerErrors(new ApiError('CONFLICT', 409), createForm())).toEqual([]);
    expect(markServerErrors(new Error('x'), createForm())).toEqual([]);
  });
});
