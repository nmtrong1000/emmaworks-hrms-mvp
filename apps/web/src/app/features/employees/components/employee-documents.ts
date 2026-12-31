import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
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

@Component({
  selector: 'app-employee-documents',
  imports: [
    DatePipe,
    EmptyState,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    MatProgressBarModule,
    TranslatePipe,
  ],
  template: `
    <section class="form-card" [attr.aria-labelledby]="headingId">
      <div class="section-head">
        <h2 class="form-title" [id]="headingId">{{ 'employees.documents.title' | translate }}</h2>
        @if (canManage()) {
          <button
            mat-stroked-button
            type="button"
            [disabled]="busy()"
            (click)="uploadClick.emit(selected())"
          >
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
        @if (canManage()) {
          <div class="selection">
            <mat-checkbox
              [checked]="selected().length === current.items.length"
              [indeterminate]="selected().length > 0 && selected().length < current.items.length"
              [disabled]="busy()"
              (change)="selectAll($event.checked)"
            >
              {{ 'employees.documents.selectAll' | translate }}
            </mat-checkbox>
            <button
              mat-button
              type="button"
              [disabled]="busy() || selected().length === 0"
              (click)="deleteClick.emit(selected())"
            >
              {{ 'employees.documents.deleteSelected' | translate: { count: selected().length } }}
            </button>
          </div>
        }
        <ul class="documents">
          @for (document of current.items; track document.id) {
            <li class="clickable">
              @if (canManage()) {
                <mat-checkbox
                  [checked]="selectedIds().has(document.id)"
                  [disabled]="busy()"
                  [aria-label]="
                    'employees.documents.select' | translate: { name: document.fileName }
                  "
                  (change)="select(document, $event.checked)"
                />
              }
              <mat-icon class="file-icon" aria-hidden="true">{{ getIcon(document) }}</mat-icon>
              <span class="document-text">
                <button
                  type="button"
                  class="row-link document-name"
                  (click)="downloadClick.emit(document)"
                  [attr.aria-label]="
                    ('common.actions.download' | translate) + ': ' + document.fileName
                  "
                >
                  {{ document.fileName }}
                </button>
                <span class="muted">
                  {{ 'enums.DocumentType.' + document.type | translate }} ·
                  {{ getSize(document) }} · {{ document.createdAt | date: 'yyyy-MM-dd' }}
                </span>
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
  readonly canManage = input(false);
  readonly busy = input(false);
  readonly errorKey = input<string | null>(null);

  /** With the selected documents. */
  readonly uploadClick = output<readonly EmployeeDocument[]>();
  readonly downloadClick = output<EmployeeDocument>();
  readonly deleteClick = output<readonly EmployeeDocument[]>();

  private readonly items = computed(() => {
    const state = this.state();
    return state.kind === 'loaded' ? state.items : [];
  });
  /** Empty again each time the list loads. */
  protected readonly selectedIds = linkedSignal<readonly EmployeeDocument[], ReadonlySet<string>>({
    source: this.items,
    computation: () => new Set(),
  });
  protected readonly selected = computed(() =>
    this.items().filter(({ id }) => this.selectedIds().has(id)),
  );

  protected readonly headingId = `documents-${++nextId}`;

  protected select(document: EmployeeDocument, isSelected: boolean): void {
    this.selectedIds.update((ids) => {
      const next = new Set(ids);
      if (isSelected) {
        next.add(document.id);
      } else {
        next.delete(document.id);
      }
      return next;
    });
  }

  protected selectAll(isSelected: boolean): void {
    this.selectedIds.set(new Set(isSelected ? this.items().map(({ id }) => id) : []));
  }

  protected getSize(document: EmployeeDocument): string {
    return formatFileSize(document.sizeBytes);
  }

  protected getIcon(document: EmployeeDocument): string {
    return document.contentType.startsWith('image/') ? 'image' : 'description';
  }
}
