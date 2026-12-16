import { getRoleFromGroups } from './role';

describe('getRoleFromGroups', () => {
  describe('given the groups Admin, HR and Employee map to one role each', () => {
    it.each([
      [['Admin'], 'ADMIN'],
      [['HR'], 'HR'],
      [['Employee'], 'EMPLOYEE'],
    ])('when the groups are %j, then the role is %s', (groups, role) => {
      const result = getRoleFromGroups(groups);

      expect(result).toBe(role);
    });

    it.each([[[]], [['HR', 'Employee']], [['Manager']], [[42]]])(
      'when the groups are %j, then there is no role',
      (groups) => {
        const result = getRoleFromGroups(groups);

        expect(result).toBeNull();
      },
    );
  });
});
