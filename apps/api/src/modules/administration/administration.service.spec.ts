import { generateTemporaryPassword } from './administration.service';
import { type Approver, canApprove, isSelfApproval } from './administration.queries';

function hr(isOnlyActiveHr: boolean): Approver {
  return { accountId: 'account-mai', employeeId: 'employee-mai', isOnlyActiveHr };
}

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

describe('canApprove', () => {
  describe('given Mai is an HR user with a profile', () => {
    it.each([
      ['another employee’s request', false, 'employee-an', true],
      ['her own request while another HR user is active', false, 'employee-mai', false],
      ['her own request as the only active HR user', true, 'employee-mai', true],
    ])(
      'when Mai approves %s, then it is allowed: %s',
      (_case, isOnlyActiveHr, employeeId, allowed) => {
        const result = canApprove(hr(isOnlyActiveHr), employeeId);

        expect(result).toBe(allowed);
      },
    );
  });
});

describe('isSelfApproval', () => {
  describe('given Mai is an HR user with a profile', () => {
    it.each([
      ['another employee’s request', false, 'employee-an', false],
      ['her own request as the only active HR user', true, 'employee-mai', true],
    ])(
      'when Mai approves %s, then it is a self approval: %s',
      (_case, isOnlyActiveHr, employeeId, self) => {
        const result = isSelfApproval(hr(isOnlyActiveHr), employeeId);

        expect(result).toBe(self);
      },
    );
  });
});
