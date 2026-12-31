import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import type { ProposedDocument } from '@app/features/employees/models/profile-change-request';

const FOLDED_COUNT = 5;

/** The documents a profile change request adds and deletes. */
@Component({
  selector: 'app-proposed-documents',
  imports: [MatButtonModule, TranslatePipe],
  template: `
    <ul>
      @for (document of shown(); track document.id) {
        <li>
          <span class="action"
            >{{ 'enums.ProfileChangeDocumentAction.' + document.action | translate }}:</span
          >
          @if (canDownload()) {
            <button
              type="button"
              class="link"
              [disabled]="busy()"
              [attr.aria-label]="('common.actions.download' | translate) + ': ' + document.fileName"
              (click)="downloadClick.emit(document)"
            >
              {{ document.fileName }}
            </button>
          } @else {
            {{ document.fileName }}
          }
          <span class="muted type">({{ 'enums.DocumentType.' + document.type | translate }})</span>
        </li>
      }
    </ul>
    @if (shown().length < documents().length) {
      <button mat-button type="button" (click)="showsAll.set(true)">
        {{ 'employees.documents.showAll' | translate: { count: documents().length } }}
      </button>
    }
  `,
  styleUrl: './proposed-documents.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposedDocuments {
  readonly documents = input.required<readonly ProposedDocument[]>();
  /** Only the files of a pending request are kept. */
  readonly canDownload = input(false);
  readonly busy = input(false);

  protected readonly showsAll = signal(false);
  protected readonly shown = computed(() =>
    this.showsAll() ? this.documents() : this.documents().slice(0, FOLDED_COUNT),
  );

  readonly downloadClick = output<ProposedDocument>();
}
