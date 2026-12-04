import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

/** Key of the chosen theme in localStorage; a preference, not personal data. */
const THEME_KEY = 'theme';

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

/**
 * Light or dark theme (DESIGN.md): the first visit follows the device setting; the top bar
 * toggle overrides it and is remembered on that device.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly mode = signal<ThemeMode>('light');

  readonly current = this.mode.asReadonly();

  restore(): void {
    const saved = this.document.defaultView?.localStorage.getItem(THEME_KEY) ?? null;
    const prefersDark =
      this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)').matches ?? false;
    this.apply(isThemeMode(saved) ? saved : prefersDark ? 'dark' : 'light', isThemeMode(saved));
  }

  toggle(): void {
    this.apply(this.mode() === 'dark' ? 'light' : 'dark', true);
    this.document.defaultView?.localStorage.setItem(THEME_KEY, this.mode());
  }

  private apply(mode: ThemeMode, isChosen: boolean): void {
    this.mode.set(mode);
    if (isChosen) {
      this.document.documentElement.dataset['theme'] = mode;
    } else {
      delete this.document.documentElement.dataset['theme'];
    }
  }
}
