import { ROLES, type Role } from '@app/core/auth/role';

export interface MenuItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly roles: readonly Role[];
  readonly group: 'own' | 'manage' | 'admin';
}

export const MENU_ITEMS: readonly MenuItem[] = [
  {
    path: '',
    label: 'shell.menu.home',
    icon: 'home',
    roles: [ROLES.ADMIN, ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE],
    group: 'own',
  },
  {
    path: 'attendance',
    label: 'shell.menu.attendance',
    icon: 'schedule',
    roles: [ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE],
    group: 'own',
  },
  {
    path: 'leave',
    label: 'shell.menu.leave',
    icon: 'beach_access',
    roles: [ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE],
    group: 'own',
  },
  {
    path: 'leave-calendar',
    label: 'shell.menu.leaveCalendar',
    icon: 'calendar_month',
    roles: [ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE],
    group: 'own',
  },
  {
    path: 'profile',
    label: 'shell.menu.profile',
    icon: 'badge',
    roles: [ROLES.HR, ROLES.MANAGER, ROLES.EMPLOYEE],
    group: 'own',
  },
  {
    path: 'employees',
    label: 'shell.menu.employees',
    icon: 'groups',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'contracts',
    label: 'shell.menu.contracts',
    icon: 'contract',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'policies',
    label: 'shell.menu.policies',
    icon: 'policy',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'team-attendance',
    label: 'shell.menu.teamAttendance',
    icon: 'fact_check',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'approvals',
    label: 'shell.menu.approvals',
    icon: 'task_alt',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'timesheets',
    label: 'shell.menu.timesheets',
    icon: 'summarize',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'payroll-settings',
    label: 'shell.menu.payrollSettings',
    icon: 'price_change',
    roles: [ROLES.HR, ROLES.MANAGER],
    group: 'manage',
  },
  {
    path: 'accounts',
    label: 'shell.menu.accounts',
    icon: 'manage_accounts',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'company-details',
    label: 'shell.menu.companyDetails',
    icon: 'domain',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'departments',
    label: 'shell.menu.departments',
    icon: 'account_tree',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'positions',
    label: 'shell.menu.positions',
    icon: 'work',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'shifts',
    label: 'shell.menu.shifts',
    icon: 'event_repeat',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'calendar',
    label: 'shell.menu.calendar',
    icon: 'event',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'leave-settings',
    label: 'shell.menu.leaveSettings',
    icon: 'beach_access',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'allowance-types',
    label: 'shell.menu.allowanceTypes',
    icon: 'payments',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'contract-templates',
    label: 'shell.menu.contractTemplates',
    icon: 'description',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
  {
    path: 'audit-log',
    label: 'shell.menu.auditLog',
    icon: 'history',
    roles: [ROLES.ADMIN],
    group: 'admin',
  },
];

export function buildMenu(role: Role): readonly MenuItem[] {
  return MENU_ITEMS.filter((item) => item.roles.includes(role));
}
