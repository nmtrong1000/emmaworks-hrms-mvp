import { Injectable, type Injector, inject } from '@angular/core';
import { MatDialogConfig } from '@angular/material/dialog';
import { MatSnackBar, MatSnackBarConfig } from '@angular/material/snack-bar';
import { TranslateService } from '@ngx-translate/core';

/**
 * Pass the page's injector so the dialog gets the shell's Material defaults. A dialog never takes
 * more than 96% of the screen.
 */
export function createDialogConfig<D>(data: D, injector?: Injector): MatDialogConfig<D> {
  const config = new MatDialogConfig<D>();
  config.data = data;
  config.injector = injector;
  config.maxWidth = '96vw';
  return config;
}

@Injectable({ providedIn: 'root' })
export class Notifier {
  private readonly snackBar = inject(MatSnackBar);
  private readonly translate = inject(TranslateService);

  show(key: string, durationMs = 3000): void {
    const config = new MatSnackBarConfig();
    config.duration = durationMs;
    this.snackBar.open(String(this.translate.instant(key)), undefined, config);
  }

  showError(key: string): void {
    this.showUntilClosed(String(this.translate.instant(key)));
  }

  showUntilClosed(message: string): void {
    const config = new MatSnackBarConfig();
    this.snackBar.open(message, String(this.translate.instant('common.actions.close')), config);
  }
}
