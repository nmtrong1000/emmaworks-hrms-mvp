import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** The initials of a person: the first letters of the last two words, or of an email. */
export function getInitials(name: string): string {
  const words = name
    .split('@')[0]
    .split(/[\s._-]+/)
    .filter((word) => word !== '');
  const letters = words.length >= 2 ? [words[words.length - 2], words[words.length - 1]] : words;
  return letters
    .map((word) => word.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** A person as a round avatar of their initials (DESIGN.md Data). */
@Component({
  selector: 'app-avatar',
  template: `<span class="avatar" aria-hidden="true">{{ initials() }}</span>`,
  styles: `
    .avatar {
      display: grid;
      place-items: center;
      width: 32px;
      height: 32px;
      border-radius: 50%;
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
      font: var(--mat-sys-label-medium);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  /** A full name or an email. */
  readonly name = input.required<string>();
  protected readonly initials = computed(() => getInitials(this.name()));
}
