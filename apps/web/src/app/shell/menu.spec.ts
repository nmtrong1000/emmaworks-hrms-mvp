import { buildMenu } from './menu';

const getLabels = (role: Parameters<typeof buildMenu>[0]) =>
  buildMenu(role).map((item) => item.label);

describe('buildMenu', () => {
  it('AC-2.07 gives Admin the account, company setup and audit log screens, without attendance or leave', () => {
    expect(getLabels('ADMIN')).toEqual([
      'shell.menu.home',
      'shell.menu.accounts',
      'shell.menu.departments',
      'shell.menu.positions',
      'shell.menu.shifts',
      'shell.menu.calendar',
      'shell.menu.leaveSettings',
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

  it('AC-3.01 gives Admin the departments, positions and shifts screens; HR views them in one', () => {
    for (const role of ['HR', 'EMPLOYEE'] as const) {
      expect(getLabels(role)).not.toContain('shell.menu.departments');
      expect(getLabels(role)).not.toContain('shell.menu.positions');
      expect(getLabels(role)).not.toContain('shell.menu.shifts');
    }
    expect(getLabels('HR')).toContain('shell.menu.policies');
    expect(getLabels('EMPLOYEE')).not.toContain('shell.menu.policies');
  });
});
