import { Injectable, type Injector, inject } from '@angular/core';
import { MatDialogConfig } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarConfig } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';

/**
 * Dialog options carrying `data`, as Material's config class. Pass the page's injector so the
 * dialog gets the shell's Material defaults (core/ui/ui-providers.ts), such as the date adapter.
 */
export function createDialogConfig<D>(data: D, injector?: Injector): MatDialogConfig<D> {
  const config = new MatDialogConfig<D>();
  config.data = data;
  config.injector = injector;
  return config;
}

/** Short messages at the bottom of the screen, by translation key. */
@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly snackBar = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  show(key: string, durationMs = 4000): void {
    const config = new MatSnackBarConfig();
    config.duration = durationMs;
    this.snackBar.open(String(this.translate.instant(key)), undefined, config);
  }

  /** A message, already translated, that stays until the user closes it. */
  showUntilClosed(message: string): void {
    const config = new MatSnackBarConfig();
    this.snackBar.open(message, String(this.translate.instant('common.actions.close')), config);
  }
}
