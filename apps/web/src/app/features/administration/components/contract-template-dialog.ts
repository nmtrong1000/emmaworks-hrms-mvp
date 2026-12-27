import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable } from 'rxjs';
import { ApiError, getErrorKey } from '@app/core/api/api-error';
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
  imports: [Busy, MatButtonModule, MatDialogModule, MatIconModule, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <div>
        <div class="file">
          <input
            #wordPicker
            class="file-input"
            type="file"
            [accept]="wordAccept"
            (change)="chooseWord(wordPicker)"
          />
          <button mat-stroked-button type="button" [disabled]="busy()" (click)="wordPicker.click()">
            <mat-icon>attach_file</mat-icon>
            {{ 'administration.templates.chooseFile' | translate }}
          </button>
          <span class="file-name" [class.muted]="word() === null">
            {{ word()?.name ?? ('administration.templates.fileHint' | translate) }}
          </span>
        </div>
        @if (wordError(); as key) {
          <p class="file-error" role="alert">{{ key | translate }}</p>
        }
      </div>
      <div>
        <div class="file">
          <input
            #tagMapPicker
            class="file-input"
            type="file"
            [accept]="tagMapAccept"
            (change)="chooseTagMap(tagMapPicker)"
          />
          <button
            mat-stroked-button
            type="button"
            [disabled]="busy()"
            (click)="tagMapPicker.click()"
          >
            <mat-icon>attach_file</mat-icon>
            {{ 'administration.templates.chooseTagMap' | translate }}
          </button>
          <span class="file-name" [class.muted]="tagMap() === null">
            {{ tagMap()?.name ?? ('administration.templates.tagMapHint' | translate) }}
          </span>
        </div>
        @if (tagMapError(); as key) {
          <p class="file-error" role="alert">{{ key | translate }}</p>
        }
      </div>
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

  protected chooseWord(picker: HTMLInputElement): void {
    const file = this.take(picker);
    if (file !== null) {
      this.word.set(file);
      this.wordError.set(findTemplateFileError(file));
    }
  }

  protected async chooseTagMap(picker: HTMLInputElement): Promise<void> {
    const file = this.take(picker);
    if (file !== null) {
      const content = parseTagMap(await file.text());
      this.tagMap.set({ name: file.name, content });
      this.tagMapError.set(content === null ? 'administration.templates.tagMapInvalid' : null);
    }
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

  /** Returns the picked file and empties the picker, so the same file can be picked again. */
  private take(picker: HTMLInputElement): File | null {
    const file = picker.files?.item(0) ?? null;
    picker.value = '';
    this.refusal.set(null);
    return file;
  }
}
