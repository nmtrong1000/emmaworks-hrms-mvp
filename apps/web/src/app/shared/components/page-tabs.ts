import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

export interface PageTab {
  /** From the root, such as `/approvals/overtime`. */
  readonly path: string;
  /** Translation key. */
  readonly label: string;
}

/** The kinds of request HR decides on in "Duyệt yêu cầu"; each tab is a page of its feature. */
export const APPROVAL_TABS: readonly PageTab[] = [
  { path: '/approvals', label: 'common.approvals.tabs.profileChanges' },
  { path: '/approvals/corrections', label: 'common.approvals.tabs.corrections' },
  { path: '/approvals/overtime', label: 'common.approvals.tabs.overtime' },
  { path: '/approvals/leave', label: 'common.approvals.tabs.leave' },
];

/** Tabs that are links to sibling pages, under the page head. */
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
          [routerLinkActiveOptions]="{ exact: true }"
          [active]="active.isActive"
        >
          {{ tab.label | translate }}
        </a>
      }
    </nav>
    <mat-tab-nav-panel #panel />
  `,
  styles: `
    :host {
      display: block;
      margin-bottom: 16px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PageTabs {
  readonly tabs = input.required<readonly PageTab[]>();
}
