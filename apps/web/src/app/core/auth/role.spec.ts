import { getRoleFromGroups } from './role';

describe('getRoleFromGroups', () => {
  it.each([
    [['Admin'], 'ADMIN'],
    [['HR'], 'HR'],
    [['Employee'], 'EMPLOYEE'],
  ])('reads %j as %s', (groups, role) => {
    expect(getRoleFromGroups(groups)).toBe(role);
  });

  it.each([[[]], [['HR', 'Employee']], [['Manager']], [[42]]])('gives no role for %j', (groups) => {
    expect(getRoleFromGroups(groups)).toBeNull();
  });
});
