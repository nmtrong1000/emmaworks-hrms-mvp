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
  styleUrl: './under-construction-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UnderConstructionPage {}
