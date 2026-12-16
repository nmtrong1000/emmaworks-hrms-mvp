import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

/** Above the title of a page opened from a list: the list as a link, then the page. */
@Component({
  selector: 'app-breadcrumb',
  imports: [MatIconModule, RouterLink, TranslatePipe],
  template: `
    <nav [attr.aria-label]="'common.breadcrumb' | translate">
      <ol>
        <li>
          <a [routerLink]="parentPath()">{{ parentLabel() | translate }}</a>
          <mat-icon aria-hidden="true">chevron_right</mat-icon>
        </li>
        <li aria-current="page">{{ current() }}</li>
      </ol>
    </nav>
  `,
  styleUrl: './breadcrumb.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Breadcrumb {
  /** From the root, such as `/employees`. */
  readonly parentPath = input.required<string>();
  /** Translation key. */
  readonly parentLabel = input.required<string>();
  /** Already translated. */
  readonly current = input.required<string>();
}
