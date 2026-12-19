import { A11yModule } from '@angular/cdk/a11y';
import { BreakpointObserver } from '@angular/cdk/layout';
import { type ConnectedPosition, OverlayModule } from '@angular/cdk/overlay';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  type OnInit,
  computed,
  contentChild,
  contentChildren,
  inject,
  input,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatMenuModule } from '@angular/material/menu';
import { MatPaginatorModule } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, type Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { TranslatePipe } from '@ngx-translate/core';
import { map } from 'rxjs';
import { ACTIONS_COLUMN, type FilterValues, PAGE_SIZES } from '@app/shared/table-config';
import type { TableState } from '@app/shared/table-state';
import { EmptyState } from './empty-state';
import { TableCard, TableCell } from './table-cell';
import { TableColumns } from './table-columns';
import { TableFilters } from './table-filters';

const PHONE_LAYOUT = '(max-width: 599px)';

/** The one table of the app: search, filters, sorting, columns and paging over a `TableState`. */
@Component({
  selector: 'app-data-table',
  imports: [
    A11yModule,
    EmptyState,
    FormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatMenuModule,
    MatPaginatorModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSortModule,
    MatTableModule,
    NgTemplateOutlet,
    OverlayModule,
    TableColumns,
    TableFilters,
    TranslatePipe,
  ],
  templateUrl: './data-table.html',
  styleUrl: './data-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataTable<Row> implements OnInit {
  readonly table = input.required<TableState<Row>>();
  /** Rows whose name is a `.row-link` that takes the clicks of the whole row. */
  readonly isClickable = input<boolean | ((row: Row) => boolean)>(false);
  readonly emptyIcon = input('inbox');
  readonly emptyTitle = input<string | null>(null);
  readonly emptyMessage = input<string | null>(null);

  protected readonly card = contentChild(TableCard);
  private readonly cellTemplates = contentChildren(TableCell);
  protected readonly cells = computed(
    () => new Map(this.cellTemplates().map((cell) => [cell.appCell(), cell.template])),
  );

  protected readonly actionsColumn = ACTIONS_COLUMN;
  protected readonly pageSizes = PAGE_SIZES;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
  ];
  protected readonly openPanel = signal<'filters' | 'settings' | null>(null);
  protected readonly isPhone = toSignal(
    inject(BreakpointObserver)
      .observe(PHONE_LAYOUT)
      .pipe(map((state) => state.matches)),
    { initialValue: false },
  );
  protected readonly columnKeys = computed(() =>
    this.table()
      .visibleColumns()
      .map(({ key }) => key),
  );
  protected readonly sortableColumns = computed(() =>
    this.table().columns.filter(({ sort }) => sort !== undefined),
  );
  protected readonly hasToolbar = computed(() => {
    const table = this.table();
    return (
      table.search.length > 0 ||
      table.filters.length > 0 ||
      table.hasSettings ||
      (this.isPhone() && this.sortableColumns().length > 0)
    );
  });

  ngOnInit(): void {
    this.table().start();
  }

  protected canClick(row: Row): boolean {
    const isClickable = this.isClickable();
    return typeof isClickable === 'function' ? isClickable(row) : isClickable;
  }

  protected setSort({ active, direction }: Sort): void {
    this.table().setSort(direction === '' ? null : { field: active, direction });
  }

  protected applyFilters(filters: FilterValues): void {
    this.openPanel.set(null);
    this.table().setFilters(filters);
  }

  protected resetFilters(): void {
    this.openPanel.set(null);
    this.table().resetFilters();
  }
}
