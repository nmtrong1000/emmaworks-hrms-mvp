import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { type Observable, filter, finalize } from 'rxjs';
import type { QueryParams } from '@app/core/api/api-client';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier, createDialogConfig } from '@app/core/ui/notifier';
import { DataTable } from '@app/shared/components/data-table';
import { TableCell } from '@app/shared/components/table-cell';
import { createTable } from '@app/shared/table-state';
import {
  ContractTemplateDialog,
  type ContractTemplateDialogData,
} from '@app/features/administration/components/contract-template-dialog';
import type {
  ContractTemplate,
  ContractTemplateKind,
} from '@app/features/administration/models/contract-template';
import { ContractTemplatesStore } from '@app/features/administration/services/contract-templates-store';

@Component({
  selector: 'app-contract-templates-page',
  imports: [
    DataTable,
    DatePipe,
    MatButtonModule,
    MatIconModule,
    MatMenuModule,
    TableCell,
    TranslatePipe,
  ],
  templateUrl: './contract-templates-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractTemplatesPage {
  private readonly store = inject(ContractTemplatesStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly notifier = inject(Notifier);
  private readonly translate = inject(TranslateService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly table = createTable({
    name: 'contract-templates',
    columns: [
      { key: 'kind', label: 'administration.templates.kind' },
      { key: 'file', label: 'administration.templates.file' },
      { key: 'actions', label: 'common.actions.label' },
    ],
    hasSettings: false,
    hasPaging: false,
    load: (query: QueryParams<'/contracts/templates'>) => this.store.list(query),
  });
  protected readonly busy = signal(false);

  /** Such as "Thay mẫu: Thử việc". */
  protected getUploadTitle({ kind, file }: ContractTemplate): string {
    const action = file === null ? 'upload' : 'replace';
    return [`administration.templates.${action}`, `enums.ContractTemplateKind.${kind}`]
      .map((key) => String(this.translate.instant(key)))
      .join(': ');
  }

  protected upload(template: ContractTemplate): void {
    this.dialog
      .open<ContractTemplateDialog, ContractTemplateDialogData, true>(
        ContractTemplateDialog,
        createDialogConfig(
          {
            title: this.getUploadTitle(template),
            save: (file, tagMap) => this.store.replace(template.kind, file, tagMap),
          },
          this.injector,
        ),
      )
      .afterClosed()
      .pipe(
        filter((saved) => saved === true),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => {
        this.notifier.show('administration.templates.saved');
        this.table.reload();
      });
  }

  protected download(kind: ContractTemplateKind, fileName: string): void {
    this.run(this.store.download(kind, fileName));
  }

  protected downloadTrial(kind: ContractTemplateKind): void {
    this.run(this.store.downloadTrial(kind));
  }

  private run(download: Observable<void>): void {
    this.busy.set(true);
    download
      .pipe(
        finalize(() => {
          this.busy.set(false);
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        error: (error: unknown) => {
          this.notifier.showError(getErrorKey(error));
        },
      });
  }
}
