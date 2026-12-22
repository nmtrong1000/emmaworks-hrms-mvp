import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import type { ProposedDocument } from '@app/features/employees/models/profile-change-request';

/** The documents a profile change request adds and deletes. */
@Component({
  selector: 'app-proposed-documents',
  imports: [TranslatePipe],
  template: `
    <ul>
      @for (document of documents(); track document.id) {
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
  `,
  styleUrl: './proposed-documents.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProposedDocuments {
  readonly documents = input.required<readonly ProposedDocument[]>();
  /** Only the files of a pending request are kept. */
  readonly canDownload = input(false);
  readonly busy = input(false);

  readonly downloadClick = output<ProposedDocument>();
}
