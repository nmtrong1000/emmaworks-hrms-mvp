import { CdkDrag, CdkDragHandle, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import type { TableState } from '@app/shared/table-state';

/** Shows, hides and moves the columns of a table; every change applies at once. */
@Component({
  selector: 'app-table-columns',
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    MatButtonModule,
    MatCheckboxModule,
    MatIconModule,
    TranslatePipe,
  ],
  template: `
    <h2>{{ 'common.table.columns' | translate }}</h2>
    <ul cdkDropList [cdkDropListDisabled]="!canMove()" (cdkDropListDropped)="drop($event)">
      @for (column of table().optionalColumns(); track column.key) {
        <li cdkDrag cdkDragLockAxis="y">
          <mat-checkbox
            [checked]="table().isVisible(column)"
            (change)="table().toggleColumn(column)"
          >
            {{ column.label | translate }}
          </mat-checkbox>
          @if (canMove()) {
            <button
              mat-icon-button
              type="button"
              cdkDragHandle
              [attr.aria-label]="
                'common.table.moveColumn' | translate: { name: column.label | translate }
              "
              (keydown.arrowUp)="move($event, $index, -1)"
              (keydown.arrowDown)="move($event, $index, 1)"
            >
              <mat-icon>drag_indicator</mat-icon>
            </button>
          }
        </li>
      }
    </ul>
    <div class="actions">
      <button mat-button type="button" (click)="table().resetSettings()">
        {{ 'common.table.reset' | translate }}
      </button>
    </div>
  `,
  styleUrl: './table-columns.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TableColumns<Row> {
  readonly table = input.required<TableState<Row>>();
  readonly canMove = input(true);

  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected drop(event: CdkDragDrop<unknown>): void {
    this.table().moveColumn(event.previousIndex, event.currentIndex);
  }

  protected move(event: Event, index: number, by: -1 | 1): void {
    event.preventDefault();
    const target = index + by;
    if (target < 0 || target >= this.table().optionalColumns().length) {
      return;
    }
    this.table().moveColumn(index, target);
    // Moving the row in the page takes the focus from its button.
    afterNextRender(
      () => {
        this.host.nativeElement
          .querySelectorAll<HTMLButtonElement>('li button')
          .item(target)
          .focus();
      },
      { injector: this.injector },
    );
  }
}
