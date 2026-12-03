import { roleFromGroups } from './role';

describe('roleFromGroups', () => {
  it.each([
    [['Admin'], 'ADMIN'],
    [['HR'], 'HR'],
    [['Employee'], 'EMPLOYEE'],
  ])('reads %j as %s', (groups, role) => {
    expect(roleFromGroups(groups)).toBe(role);
  });

  it.each([[[]], [['HR', 'Employee']], [['Manager']], [[42]]])('gives no role for %j', (groups) => {
    expect(roleFromGroups(groups)).toBeNull();
  });
});
