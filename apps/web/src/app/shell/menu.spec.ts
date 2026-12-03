import { menuFor } from './menu';

const labels = (role: Parameters<typeof menuFor>[0]) => menuFor(role).map((item) => item.label);

describe('menuFor', () => {
  it('AC-2.07 gives Admin the account, settings and audit log screens, without attendance or leave', () => {
    expect(labels('ADMIN')).toEqual([
      'shell.menu.home',
      'shell.menu.employees',
      'shell.menu.accounts',
      'shell.menu.settings',
      'shell.menu.auditLog',
    ]);
  });

  it('AC-2.07 gives Employee only their own screens', () => {
    expect(labels('EMPLOYEE')).toEqual([
      'shell.menu.home',
      'shell.menu.attendance',
      'shell.menu.leave',
      'shell.menu.leaveCalendar',
      'shell.menu.profile',
    ]);
  });

  it('AC-2.07 gives HR their own screens and the HR screens, without Admin screens', () => {
    const hr = labels('HR');
    expect(hr).toContain('shell.menu.approvals');
    expect(hr).toContain('shell.menu.attendance');
    expect(hr).not.toContain('shell.menu.accounts');
    expect(hr).not.toContain('shell.menu.auditLog');
  });
});
