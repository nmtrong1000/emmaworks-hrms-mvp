import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

/** Opened by menu items whose screens come in a later phase. */
@Component({
  selector: 'app-under-construction-page',
  imports: [MatIconModule, TranslatePipe],
  template: `
    <section class="empty">
      <mat-icon aria-hidden="true">construction</mat-icon>
      <h1>{{ 'shell.underConstruction.title' | translate }}</h1>
      <p>{{ 'shell.underConstruction.body' | translate }}</p>
    </section>
  `,
  styles: `
    .empty {
      display: grid;
      justify-items: center;
      gap: 8px;
      padding: 48px 16px;
      text-align: center;
      color: var(--mat-sys-on-surface-variant);
    }
    h1 {
      margin: 0;
      font: var(--mat-sys-title-large);
      color: var(--mat-sys-on-surface);
    }
    p {
      margin: 0;
    }
    mat-icon {
      width: 48px;
      height: 48px;
      font-size: 48px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnderConstructionPage {}
