import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { type IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

export interface PageTab {
  readonly path: string;
  readonly label: string;
}

export const APPROVAL_TABS: readonly PageTab[] = [
  { path: '/approvals', label: 'common.approvals.tabs.profileChanges' },
  { path: '/approvals/corrections', label: 'common.approvals.tabs.corrections' },
  { path: '/approvals/overtime', label: 'common.approvals.tabs.overtime' },
  { path: '/approvals/leave', label: 'common.approvals.tabs.leave' },
];

export const POLICY_TABS: readonly PageTab[] = [
  { path: '/policies/company-details', label: 'shell.menu.companyDetails' },
  { path: '/policies/departments', label: 'shell.menu.departments' },
  { path: '/policies/positions', label: 'shell.menu.positions' },
  { path: '/policies/shifts', label: 'shell.menu.shifts' },
  { path: '/policies/calendar', label: 'shell.menu.calendar' },
  { path: '/policies/leave-types', label: 'shell.menu.leaveSettings' },
  { path: '/policies/allowance-types', label: 'shell.menu.allowanceTypes' },
  { path: '/policies/payroll-settings', label: 'shell.menu.payrollSettings' },
];

@Component({
  selector: 'app-page-tabs',
  imports: [MatTabsModule, RouterLink, RouterLinkActive, TranslatePipe],
  template: `
    <nav mat-tab-nav-bar [tabPanel]="panel" mat-stretch-tabs="false">
      @for (tab of tabs(); track tab.path) {
        <a
          mat-tab-link
          [routerLink]="tab.path"
          routerLinkActive
          #active="routerLinkActive"
          [routerLinkActiveOptions]="match"
          [active]="active.isActive"
        >
          {{ tab.label | translate }}
        </a>
      }
    </nav>
    <mat-tab-nav-panel #panel />
  `,
  styleUrl: './page-tabs.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageTabs {
  readonly tabs = input.required<readonly PageTab[]>();

  /** A tab stays active when the address also has a filter, such as one day of leave. */
  protected readonly match: IsActiveMatchOptions = {
    paths: 'exact',
    queryParams: 'ignored',
    matrixParams: 'ignored',
    fragment: 'ignored',
  };
}
