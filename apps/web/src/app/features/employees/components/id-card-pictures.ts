import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { DOCUMENT_TYPES } from '@app/core/api/enums';
import { FilePicker } from '@app/shared/components/file-picker';
import {
  type ChosenDocument,
  PROOF_ACCEPT,
  checkProofFile,
  formatFileSize,
  getDocumentContentType,
} from '@app/features/employees/models/employee-document';

type CardSide = 'idFront' | 'idBack';
const CARD_SIDES: readonly CardSide[] = ['idFront', 'idBack'];

/** The form keeps it, so the chosen pictures stay while the fields are hidden. */
export class ChosenCardPictures {
  private readonly files = signal<Partial<Record<CardSide, File>>>({});
  private readonly errors = signal<Partial<Record<CardSide, string>>>({});

  choose(side: CardSide, file: File): void {
    this.files.update((files) => ({ ...files, [side]: file }));
    this.errors.update((errors) => ({ ...errors, [side]: checkProofFile(file) ?? undefined }));
  }

  getName(side: CardSide): string | null {
    const file = this.files()[side];
    return file === undefined ? null : `${file.name} · ${formatFileSize(file.size)}`;
  }

  getError(side: CardSide): string | null {
    return this.errors()[side] ?? null;
  }

  /** Null when a picture is wrong, or missing while both sides are required. */
  read(need: 'required' | 'optional'): ChosenDocument[] | null {
    const chosen: ChosenDocument[] = [];
    for (const side of CARD_SIDES) {
      const file = this.files()[side];
      const contentType = file === undefined ? null : getDocumentContentType(file.name);
      if (file === undefined && need === 'required') {
        this.errors.update((errors) => ({ ...errors, [side]: 'validation.required' }));
      } else if (file !== undefined && contentType !== null && this.getError(side) === null) {
        chosen.push({ type: DOCUMENT_TYPES.ID_CARD_COPY, file, contentType });
      }
    }
    return CARD_SIDES.every((side) => this.getError(side) === null) ? chosen : null;
  }
}

@Component({
  selector: 'app-id-card-pictures',
  imports: [FilePicker, TranslatePipe],
  template: `
    @for (side of sides; track side) {
      <app-file-picker
        [label]="'employees.proofs.' + side | translate"
        [hint]="'employees.proofs.fileHint' | translate"
        [accept]="accept"
        [fileName]="pictures().getName(side)"
        [errorKey]="pictures().getError(side)"
        [disabled]="disabled()"
        (fileChosen)="pictures().choose(side, $event)"
      />
    }
  `,
  styleUrl: './id-card-pictures.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IdCardPictures {
  readonly pictures = input.required<ChosenCardPictures>();
  readonly disabled = input(false);

  protected readonly sides = CARD_SIDES;
  protected readonly accept = PROOF_ACCEPT;
}
