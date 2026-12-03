import { roleFromGroups } from './role';

describe('roleFromGroups', () => {
  it.each([
    [['Admin'], 'ADMIN'],
    [['HR'], 'HR'],
    [['Employee'], 'EMPLOYEE'],
    [['Employee', 'SomethingElse'], 'EMPLOYEE'],
  ])('reads %j as %s', (groups, role) => {
    expect(roleFromGroups(groups)).toBe(role);
  });

  it.each([[[]], [['HR', 'Employee']], [['Manager']]])('gives no role for %j', (groups) => {
    expect(roleFromGroups(groups)).toBeNull();
  });
});
