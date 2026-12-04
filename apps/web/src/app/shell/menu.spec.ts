import { buildMenu } from './menu';

const getLabels = (role: Parameters<typeof buildMenu>[0]) =>
  buildMenu(role).map((item) => item.label);

describe('buildMenu', () => {
  it('AC-2.07 gives Admin the account, settings and audit log screens, without attendance or leave', () => {
    expect(getLabels('ADMIN')).toEqual([
      'shell.menu.home',
      'shell.menu.employees',
      'shell.menu.accounts',
      'shell.menu.settings',
      'shell.menu.auditLog',
    ]);
  });

  it('AC-2.07 gives Employee only their own screens', () => {
    expect(getLabels('EMPLOYEE')).toEqual([
      'shell.menu.home',
      'shell.menu.attendance',
      'shell.menu.leave',
      'shell.menu.leaveCalendar',
      'shell.menu.profile',
    ]);
  });

  it('AC-2.07 gives HR their own screens and the HR screens, without Admin screens', () => {
    const hr = getLabels('HR');
    expect(hr).toContain('shell.menu.approvals');
    expect(hr).toContain('shell.menu.attendance');
    expect(hr).not.toContain('shell.menu.accounts');
    expect(hr).not.toContain('shell.menu.auditLog');
  });

  it('AC-3.01 gives only HR the departments and positions screens, one each', () => {
    expect(getLabels('HR')).toEqual(
      expect.arrayContaining(['shell.menu.departments', 'shell.menu.positions']),
    );
    for (const role of ['ADMIN', 'EMPLOYEE'] as const) {
      expect(getLabels(role)).not.toContain('shell.menu.departments');
      expect(getLabels(role)).not.toContain('shell.menu.positions');
    }
  });
});
