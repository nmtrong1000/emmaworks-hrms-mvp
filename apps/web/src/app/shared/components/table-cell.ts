import { Directive, TemplateRef, inject, input } from '@angular/core';
import type { TableState } from '@app/shared/table-state';

interface RowContext<Row> {
  readonly $implicit: Row;
}

/** The content of one column: `*appCell="'name'; of: table; let row"`. */
@Directive({ selector: '[appCell]' })
export class TableCell<Row> {
  readonly appCell = input.required<string>();
  /** Gives `row` its type. */
  readonly appCellOf = input.required<TableState<Row>>();

  readonly template = inject<TemplateRef<RowContext<Row>>>(TemplateRef);

  static ngTemplateContextGuard<Row>(
    _directive: TableCell<Row>,
    context: unknown,
  ): context is RowContext<Row> {
    return context !== null;
  }
}

/** A card of the screen's own for a phone, instead of the one the table builds from the cells. */
@Directive({ selector: '[appCard]' })
export class TableCard<Row> {
  readonly appCardOf = input.required<TableState<Row>>();

  readonly template = inject<TemplateRef<RowContext<Row>>>(TemplateRef);

  static ngTemplateContextGuard<Row>(
    _directive: TableCard<Row>,
    context: unknown,
  ): context is RowContext<Row> {
    return context !== null;
  }
}
