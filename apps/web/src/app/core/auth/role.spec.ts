import { getRoleFromGroups, hasHrPermissions } from './role';

describe('getRoleFromGroups', () => {
  describe('given the groups Admin, HR, Manager and Employee map to one role each', () => {
    it.each([
      [['Admin'], 'ADMIN'],
      [['HR'], 'HR'],
      [['Manager'], 'MANAGER'],
      [['Employee'], 'EMPLOYEE'],
    ])('when the groups are %j, then the role is %s', (groups, role) => {
      const result = getRoleFromGroups(groups);

      expect(result).toBe(role);
    });

    it.each([[[]], [['HR', 'Employee']], [['Director']], [[42]]])(
      'when the groups are %j, then there is no role',
      (groups) => {
        const result = getRoleFromGroups(groups);

        expect(result).toBeNull();
      },
    );
  });
});

describe('hasHrPermissions', () => {
  describe('given HR and Manager have the HR permissions', () => {
    it.each([
      ['ADMIN', false],
      ['HR', true],
      ['MANAGER', true],
      ['EMPLOYEE', false],
    ] as const)('when the role is %s, then the answer is %s', (role, expected) => {
      const result = hasHrPermissions(role);

      expect(result).toBe(expected);
    });

    it('when no one is logged in, then the answer is false', () => {
      const result = hasHrPermissions(undefined);

      expect(result).toBe(false);
    });
  });
});
