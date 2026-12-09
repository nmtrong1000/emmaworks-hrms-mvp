import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { TranslatePipe } from '@ngx-translate/core';
import type { ListState } from '@app/core/api/list-state';
import { EmptyState } from '@app/shared/components/empty-state';
import {
  type EmployeeDocument,
  formatFileSize,
} from '@app/features/employees/models/employee-document';

let nextId = 0;

/**
 * The documents section of a profile (BRD 4.1): the list with download, and upload and delete
 * when the user manages the documents. The page loads the list and runs the actions.
 */
@Component({
  selector: 'app-employee-documents',
  imports: [
    DatePipe,
    EmptyState,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    TranslatePipe,
  ],
  template: `
    <section class="form-card" [attr.aria-labelledby]="headingId">
      <div class="section-head">
        <h2 class="form-title" [id]="headingId">{{ 'employees.documents.title' | translate }}</h2>
        @if (canManage()) {
          <button mat-stroked-button type="button" [disabled]="busy()" (click)="uploadClick.emit()">
            <mat-icon>upload</mat-icon>
            {{ 'employees.documents.upload' | translate }}
          </button>
        }
      </div>

      @if (errorKey(); as key) {
        <p class="page-notice error" role="alert">{{ key | translate }}</p>
      }
      @let current = state();
      @if (current.kind === 'failed') {
        <p class="page-notice error" role="alert">{{ current.errorKey | translate }}</p>
      } @else if (current.kind === 'loading') {
        <mat-progress-bar mode="indeterminate" />
      } @else if (current.items.length === 0) {
        <app-empty-state
          icon="folder_open"
          [title]="'employees.documents.empty' | translate"
          [message]="
            (canManage() ? 'employees.documents.emptyHr' : 'employees.documents.emptyOwn')
              | translate
          "
        />
      } @else {
        <ul class="documents">
          @for (document of current.items; track document.id) {
            <li>
              <mat-icon class="file-icon" aria-hidden="true">{{ getIcon(document) }}</mat-icon>
              <span class="document-text">
                <span class="document-name">{{ document.fileName }}</span>
                <span class="muted">
                  {{ 'enums.DocumentType.' + document.type | translate }} ·
                  {{ getSize(document) }} · {{ document.createdAt | date: 'yyyy-MM-dd' }}
                </span>
              </span>
              <span class="document-actions">
                <button
                  mat-icon-button
                  type="button"
                  [disabled]="busy()"
                  [attr.aria-label]="
                    ('common.actions.download' | translate) + ' ' + document.fileName
                  "
                  (click)="downloadClick.emit(document)"
                >
                  <mat-icon>download</mat-icon>
                </button>
                @if (canManage()) {
                  <button
                    mat-icon-button
                    type="button"
                    [disabled]="busy()"
                    [attr.aria-label]="
                      ('common.actions.delete' | translate) + ' ' + document.fileName
                    "
                    (click)="deleteClick.emit(document)"
                  >
                    <mat-icon>delete</mat-icon>
                  </button>
                }
              </span>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styleUrl: './employee-documents.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EmployeeDocuments {
  readonly state = input.required<ListState<EmployeeDocument>>();
  /** True for HR, and for the only active HR user on their own profile. */
  readonly canManage = input(false);
  readonly busy = input(false);
  readonly errorKey = input<string | null>(null);

  readonly uploadClick = output();
  readonly downloadClick = output<EmployeeDocument>();
  readonly deleteClick = output<EmployeeDocument>();

  protected readonly headingId = `documents-${++nextId}`;

  protected getSize(document: EmployeeDocument): string {
    return formatFileSize(document.sizeBytes);
  }

  protected getIcon(document: EmployeeDocument): string {
    return document.contentType.startsWith('image/') ? 'image' : 'description';
  }
}
