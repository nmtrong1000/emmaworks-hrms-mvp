import { Injectable, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

/** Route titles are translation keys; the page title is "<translated title> · Emmaworks". */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly translate = inject(TranslateService);
  private readonly key = signal<string | null>(null);

  /** Translation key of the open page's title, shown in the top bar. */
  readonly pageTitleKey = this.key.asReadonly();

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const key = this.buildTitle(snapshot);
    if (key === undefined) {
      return;
    }
    this.key.set(key);
    this.translate.get([key, 'common.appName']).subscribe({
      next: (texts: Record<string, string>) => {
        this.title.setTitle(`${texts[key] ?? key} · ${texts['common.appName'] ?? ''}`);
      },
      error: () => {
        this.title.setTitle(key);
      },
    });
  }
}
