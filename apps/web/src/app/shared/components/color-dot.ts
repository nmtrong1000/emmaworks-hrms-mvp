import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** The color itself in the light theme, a lighter one in the dark theme. */
export function getThemedColor(color: string): string {
  return `light-dark(${color}, color-mix(in oklab, ${color} 55%, white))`;
}

@Component({
  selector: 'app-color-dot',
  template: '',
  host: { 'aria-hidden': 'true', '[style.background]': 'background()' },
  styleUrl: './color-dot.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColorDot {
  readonly color = input.required<string>();

  protected readonly background = computed(() => getThemedColor(this.color()));
}
