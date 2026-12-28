import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable } from 'rxjs';
import { ApiError, getErrorKey } from '@app/core/api/api-error';
import { FilePicker } from '@app/shared/components/file-picker';
import { Busy } from '@app/shared/directives/busy';
import {
  TAG_MAP_ACCEPT,
  TEMPLATE_ACCEPT,
  findTemplateFileError,
  parseTagMap,
} from '@app/features/administration/models/contract-template';

export interface ContractTemplateDialogData {
  /** Translated. */
  readonly title: string;
  readonly save: (file: File, tagMap: object) => Observable<unknown>;
}

interface Refusal {
  readonly messageKey: string;
  /** The fields the system has no data for. */
  readonly names: string;
}

@Component({
  selector: 'app-contract-template-dialog',
  host: { class: 'dialog-small' },
  imports: [Busy, FilePicker, MatButtonModule, MatDialogModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <app-file-picker
        [label]="'administration.templates.wordFile' | translate"
        [hint]="'administration.templates.fileHint' | translate"
        [accept]="wordAccept"
        [fileName]="word()?.name ?? null"
        [errorKey]="wordError()"
        [disabled]="busy()"
        (fileChosen)="chooseWord($event)"
      />
      <app-file-picker
        icon="data_object"
        [label]="'administration.templates.tagMapFile' | translate"
        [hint]="'administration.templates.tagMapHint' | translate"
        [accept]="tagMapAccept"
        [fileName]="tagMap()?.name ?? null"
        [errorKey]="tagMapError()"
        [disabled]="busy()"
        (fileChosen)="chooseTagMap($event)"
      />
      @if (refusal(); as reason) {
        <p class="file-error" role="alert">
          {{ reason.messageKey | translate: { names: reason.names } }}
        </p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="undefined" [disabled]="busy()">
        {{ 'common.actions.cancel' | translate }}
      </button>
      <button mat-flat-button type="button" [appBusy]="busy()" [disabled]="busy()" (click)="save()">
        {{ 'common.actions.save' | translate }}
      </button>
    </mat-dialog-actions>
  `,
  styleUrl: './contract-template-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractTemplateDialog {
  protected readonly data = inject<ContractTemplateDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject<MatDialogRef<ContractTemplateDialog, true>>(MatDialogRef);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly wordAccept = TEMPLATE_ACCEPT;
  protected readonly tagMapAccept = TAG_MAP_ACCEPT;
  protected readonly word = signal<File | null>(null);
  protected readonly wordError = signal<string | null>(null);
  protected readonly tagMap = signal<{ name: string; content: object | null } | null>(null);
  protected readonly tagMapError = signal<string | null>(null);
  protected readonly refusal = signal<Refusal | null>(null);
  protected readonly busy = signal(false);

  protected chooseWord(file: File): void {
    this.refusal.set(null);
    this.word.set(file);
    this.wordError.set(findTemplateFileError(file));
  }

  protected async chooseTagMap(file: File): Promise<void> {
    this.refusal.set(null);
    const content = parseTagMap(await file.text());
    this.tagMap.set({ name: file.name, content });
    this.tagMapError.set(content === null ? 'administration.templates.tagMapInvalid' : null);
  }

  protected save(): void {
    const word = this.word();
    const tagMap = this.tagMap();
    if (word === null) {
      this.wordError.set('validation.required');
    }
    if (tagMap === null) {
      this.tagMapError.set('validation.required');
    }
    const content = tagMap?.content ?? null;
    if (word === null || content === null || this.wordError() !== null) {
      return;
    }
    this.refusal.set(null);
    this.busy.set(true);
    this.data
      .save(word, content)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.dialogRef.close(true);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.refusal.set({
            messageKey: getErrorKey(error),
            names:
              error instanceof ApiError ? error.details.map(({ field }) => field).join(', ') : '',
          });
        },
      });
  }
}
