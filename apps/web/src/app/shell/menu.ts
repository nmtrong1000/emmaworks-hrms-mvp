import type { Role } from '@app/core/auth/role';

/** One item of the side menu. */
export interface MenuItem {
  /** Path without the leading slash; '' is the home page. */
  readonly path: string;
  /** Translation key of the label, also the page title. */
  readonly label: string;
  /** Material Symbols name. */
  readonly icon: string;
  /** Roles that see the item and may open the page (BRD 4.5). */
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
    roles: ['ADMIN', 'HR'],
    group: 'manage',
  },
  {
    path: 'departments',
    label: 'shell.menu.departments',
    icon: 'account_tree',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'positions',
    label: 'shell.menu.positions',
    icon: 'work',
    roles: ['HR'],
    group: 'manage',
  },
  {
    path: 'shifts',
    label: 'shell.menu.shifts',
    icon: 'event_repeat',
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
    path: 'settings',
    label: 'shell.menu.settings',
    icon: 'settings',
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
