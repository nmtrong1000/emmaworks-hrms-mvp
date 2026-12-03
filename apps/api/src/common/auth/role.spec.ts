import { getRoleFromGroups } from './role';

describe('getRoleFromGroups', () => {
  it.each([
    [['Admin'], 'ADMIN'],
    [['HR'], 'HR'],
    [['Employee'], 'EMPLOYEE'],
    [['Employee', 'SomethingElse'], 'EMPLOYEE'],
  ])('reads %j as %s', (groups, role) => {
    expect(getRoleFromGroups(groups)).toBe(role);
  });

  it.each([[[]], [['HR', 'Employee']], [['Manager']]])('gives no role for %j', (groups) => {
    expect(getRoleFromGroups(groups)).toBeNull();
  });
});
