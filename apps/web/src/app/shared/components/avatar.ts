import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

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

@Component({
  selector: 'app-avatar',
  template: `<span class="avatar" aria-hidden="true">{{ initials() }}</span>`,
  styleUrl: './avatar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  readonly name = input.required<string>();
  protected readonly initials = computed(() => getInitials(this.name()));
}
