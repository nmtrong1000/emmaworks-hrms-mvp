import type { Role } from '@app/core/auth/role';

/** One item of the side menu. */
export interface MenuItem {
  /** Path without the leading slash; '' is the home page. */
  readonly path: string;
  /** Translation key of the label, also the page title. */
  readonly label: string;
  /** Material Symbols name. */
  readonly icon: string;
  /** Roles that see the item and may open the page. */
  readonly roles: readonly Role[];
  /** Items of one group are shown together under the group's heading. */
  readonly group: 'own' | 'manage' | 'admin';
}

const EVERYONE: readonly Role[] = ['ADMIN', 'HR', 'EMPLOYEE'];
const STAFF: readonly Role[] = ['HR', 'EMPLOYEE'];

/** The menu of every role. Screens of later phases open the "under construction" page until built. */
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
    path: 'reports',
    label: 'shell.menu.reports',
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
