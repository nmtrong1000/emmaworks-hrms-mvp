import { Injectable, inject } from '@angular/core';
import { MatPaginatorIntl } from '@angular/material/paginator';
import { TranslateService } from '@ngx-translate/core';

/** Paginator texts in the UI language: "Số dòng: 20 · 1–6 / 6" (docs/ui-mockup.html). */
@Injectable()
export class TranslatedPaginatorIntl extends MatPaginatorIntl {
  private readonly translate = inject(TranslateService);

  constructor() {
    super();
    this.translate.onLangChange.subscribe(() => {
      this.setLabels();
      this.changes.next();
    });
    this.setLabels();
  }

  override getRangeLabel = (page: number, pageSize: number, length: number): string => {
    const start = length === 0 ? 0 : page * pageSize + 1;
    const end = Math.min((page + 1) * pageSize, length);
    return `${String(start)}–${String(end)} / ${String(length)}`;
  };

  private setLabels(): void {
    this.itemsPerPageLabel = String(this.translate.instant('common.paginator.pageSize'));
    this.nextPageLabel = String(this.translate.instant('common.paginator.next'));
    this.previousPageLabel = String(this.translate.instant('common.paginator.previous'));
    this.firstPageLabel = String(this.translate.instant('common.paginator.first'));
    this.lastPageLabel = String(this.translate.instant('common.paginator.last'));
  }
}
