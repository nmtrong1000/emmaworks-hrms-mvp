import { buildMenu } from './menu';

const getLabels = (role: Parameters<typeof buildMenu>[0]) =>
  buildMenu(role).map((item) => item.label);

describe('AC-2.07 each role sees only its own screens in the menu', () => {
  describe('given the screens of the whole app', () => {
    it('when Admin opens the menu, then it has the account, company setup and audit log screens only', () => {
      const labels = getLabels('ADMIN');

      expect(labels).toEqual([
        'shell.menu.home',
        'shell.menu.accounts',
        'shell.menu.companyDetails',
        'shell.menu.departments',
        'shell.menu.positions',
        'shell.menu.shifts',
        'shell.menu.calendar',
        'shell.menu.leaveSettings',
        'shell.menu.allowanceTypes',
        'shell.menu.contractTemplates',
        'shell.menu.auditLog',
      ]);
    });

    it('when Employee opens the menu, then it has only their own screens', () => {
      const labels = getLabels('EMPLOYEE');

      expect(labels).toEqual([
        'shell.menu.home',
        'shell.menu.attendance',
        'shell.menu.leave',
        'shell.menu.leaveCalendar',
        'shell.menu.profile',
      ]);
    });

    it('when HR opens the menu, then it has their own screens and the HR screens', () => {
      const labels = getLabels('HR');

      expect(labels).toEqual(
        expect.arrayContaining(['shell.menu.approvals', 'shell.menu.attendance']),
      );
    });

    it.each(['shell.menu.accounts', 'shell.menu.auditLog', 'shell.menu.contractTemplates'])(
      'when HR opens the menu, then it has no %s',
      (label) => {
        const labels = getLabels('HR');

        expect(labels).not.toContain(label);
      },
    );
  });
});

describe('AC-3.01 Admin manages departments, positions and shifts; HR views them', () => {
  describe('given the screens of the whole app', () => {
    it.each(
      (['HR', 'EMPLOYEE'] as const).flatMap((role) =>
        ['shell.menu.departments', 'shell.menu.positions', 'shell.menu.shifts'].map(
          (label) => [role, label] as const,
        ),
      ),
    )('when %s opens the menu, then it has no %s', (role, label) => {
      const labels = getLabels(role);

      expect(labels).not.toContain(label);
    });

    it.each([
      ['HR', true],
      ['EMPLOYEE', false],
    ] as const)(
      'when %s opens the menu, then the company policies screen shows: %s',
      (role, shown) => {
        const labels = getLabels(role);

        expect(labels.includes('shell.menu.policies')).toBe(shown);
      },
    );
  });
});

describe('AC-10.01 HR opens the monthly timesheet from the menu', () => {
  describe('given the screens of the whole app', () => {
    it.each([
      ['HR', true],
      ['EMPLOYEE', false],
      ['ADMIN', false],
    ] as const)('when %s opens the menu, then the timesheet screen shows: %s', (role, shown) => {
      const labels = getLabels(role);

      expect(labels.includes('shell.menu.timesheets')).toBe(shown);
    });
  });
});

describe('AC-18.02 a Manager has every screen of HR and none of Admin', () => {
  describe('given the screens of the whole app', () => {
    it('when a Manager opens the menu, then it is the menu of HR', () => {
      const labels = getLabels('MANAGER');

      expect(labels).toEqual(getLabels('HR'));
    });
  });
});

describe('AC-16.01 HR opens the payroll settings from the menu', () => {
  describe('given the screens of the whole app', () => {
    it.each([
      ['HR', true],
      ['MANAGER', true],
      ['EMPLOYEE', false],
      ['ADMIN', false],
    ] as const)('when %s opens the menu, then the payroll settings show: %s', (role, shown) => {
      expect(getLabels(role).includes('shell.menu.payrollSettings')).toBe(shown);
    });
  });
});
