import {
  generateTemporaryPassword,
  type Approver,
  canApprove,
  isSelfApproval,
} from './administration.service';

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

describe('approval policy', () => {
  const hr = (isOnlyActiveHr: boolean): Approver => ({
    accountId: 'account-mai',
    employeeId: 'employee-mai',
    isOnlyActiveHr,
  });

  it('lets HR approve another employee’s request', () => {
    expect(canApprove(hr(false), 'employee-an')).toBe(true);
    expect(isSelfApproval(hr(false), 'employee-an')).toBe(false);
  });

  it('lets HR approve their own request only as the only active HR user', () => {
    expect(canApprove(hr(false), 'employee-mai')).toBe(false);
    expect(canApprove(hr(true), 'employee-mai')).toBe(true);
    expect(isSelfApproval(hr(true), 'employee-mai')).toBe(true);
  });
});
