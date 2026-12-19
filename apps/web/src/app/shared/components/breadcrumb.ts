import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { type Params, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-breadcrumb',
  imports: [MatIconModule, RouterLink, TranslatePipe],
  template: `
    <nav [attr.aria-label]="'common.breadcrumb' | translate">
      <ol>
        <li>
          <a [routerLink]="parentPath()" [queryParams]="parentQueryParams()">{{
            parentLabel() | translate
          }}</a>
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
  readonly parentPath = input.required<string>();
  readonly parentQueryParams = input<Params>({});
  readonly parentLabel = input.required<string>();
  readonly current = input.required<string>();
}
