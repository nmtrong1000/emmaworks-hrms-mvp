import { Directive, inject, input } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';

/**
 * Shows under a field the message of the API's error on it, which `FormErrorToast` set; empty
 * otherwise. Put one in every form field of a form that sends a request:
 *
 * `<mat-error [appServerError]="form.controls.phone" />`
 */
@Directive({
  selector: 'mat-error[appServerError]',
  // Hidden while empty, so it takes no line under the field.
  host: {
    '[textContent]': 'getMessage()',
    '[style.display]': "getMessage() === '' ? 'none' : null",
  },
})
export class ServerError {
  readonly appServerError = input.required<AbstractControl>();

  private readonly translate = inject(TranslateService);

  protected getMessage(): string {
    const key: unknown = this.appServerError().getError('server');
    return typeof key === 'string' ? String(this.translate.instant(key)) : '';
  }
}
