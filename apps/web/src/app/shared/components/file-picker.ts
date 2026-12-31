import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TranslatePipe } from '@ngx-translate/core';

/** The field of a file to upload. The parent keeps the chosen file and checks it. */
@Component({
  selector: 'app-file-picker',
  imports: [MatIconModule, TranslatePipe],
  template: `
    <input
      #picker
      type="file"
      [accept]="accept()"
      [multiple]="multiple()"
      (change)="choose(picker)"
    />
    <button
      type="button"
      [class.invalid]="errorKey() !== null"
      [disabled]="disabled()"
      (click)="picker.click()"
    >
      <mat-icon>{{ icon() }}</mat-icon>
      <span class="text">
        <span class="label">{{ label() }}</span>
        <span class="name" [class.muted]="fileName() === null">{{ fileName() ?? hint() }}</span>
      </span>
      <span class="action">
        {{ (fileName() === null ? 'common.actions.choose' : 'common.actions.change') | translate }}
      </span>
    </button>
    @if (errorKey(); as key) {
      <p role="alert">{{ key | translate }}</p>
    }
  `,
  styleUrl: './file-picker.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilePicker {
  readonly label = input.required<string>();
  /** The allowed types and size, shown until a file is chosen. */
  readonly hint = input.required<string>();
  readonly accept = input.required<string>();
  readonly icon = input('description');
  readonly fileName = input<string | null>(null);
  readonly errorKey = input<string | null>(null);
  readonly disabled = input(false);
  readonly multiple = input(false);
  /** Once for each file. */
  readonly fileChosen = output<File>();

  protected choose(picker: HTMLInputElement): void {
    const files = [...(picker.files ?? [])];
    // Emptied, so the same file can be chosen again.
    picker.value = '';
    for (const file of files) {
      this.fileChosen.emit(file);
    }
  }
}
