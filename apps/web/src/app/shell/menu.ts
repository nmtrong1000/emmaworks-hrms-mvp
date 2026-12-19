import type { Role } from '@app/core/auth/role';

export interface MenuItem {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly roles: readonly Role[];
  readonly group: 'own' | 'manage' | 'admin';
}

const EVERYONE: readonly Role[] = ['ADMIN', 'HR', 'EMPLOYEE'];
const STAFF: readonly Role[] = ['HR', 'EMPLOYEE'];

export const MENU_ITEMS: readonly MenuItem[] = [
  { path: '', label: 'shell.menu.home', icon: 'home', roles: EVERYONE, group: 'own' },
  {
    path: 'attendance',
    label: 'shell.menu.attendance',
    icon: 'schedule',
    roles: STAFF,
    group: 'own',
  },
  { path: 'leave', label: 'shell.menu.leave', icon: 'beach_access', roles: STAFF, group: 'own' },
  {
    path: 'leave-calendar',
    label: 'shell.menu.leaveCalendar',
    icon: 'calendar_month',
    roles: STAFF,
    group: 'own',
  },
  { path: 'profile', label: 'shell.menu.profile', icon: 'badge', roles: STAFF, group: 'own' },
  {
    path: 'employees',
    label: 'shell.menu.employees',
    icon: 'groups',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'policies',
    label: 'shell.menu.policies',
    icon: 'policy',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'team-attendance',
    label: 'shell.menu.teamAttendance',
    icon: 'fact_check',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'approvals',
    label: 'shell.menu.approvals',
    icon: 'task_alt',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'timesheets',
    label: 'shell.menu.timesheets',
    icon: 'summarize',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'accounts',
    label: 'shell.menu.accounts',
    icon: 'manage_accounts',
    roles: ['ADMIN'],
    group: 'admin',
  },
  {
    path: 'departments',
    label: 'shell.menu.departments',
    icon: 'account_tree',
    roles: ['ADMIN'],
    group: 'admin',
  },
  {
    path: 'positions',
    label: 'shell.menu.positions',
    icon: 'work',
    roles: ['ADMIN'],
    group: 'admin',
  },
  {
    path: 'shifts',
    label: 'shell.menu.shifts',
    icon: 'event_repeat',
    roles: ['ADMIN'],
    group: 'admin',
  },
  {
    path: 'calendar',
    label: 'shell.menu.calendar',
    icon: 'event',
    roles: ['ADMIN'],
    group: 'admin',
  },
  {
    path: 'leave-settings',
    label: 'shell.menu.leaveSettings',
    icon: 'beach_access',
    roles: ['ADMIN'],
    group: 'admin',
  },
  {
    path: 'audit-log',
    label: 'shell.menu.auditLog',
    icon: 'history',
    roles: ['ADMIN'],
    group: 'admin',
  },
];

export function buildMenu(role: Role): readonly MenuItem[] {
  return MENU_ITEMS.filter((item) => item.roles.includes(role));
}
