import { Injectable, inject } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier } from '@app/core/ui/notifier';
import { markServerErrors } from './form-error';

export interface FormErrorOptions {
  /** The form sent: the fields the API refused get their message under them. */
  readonly form?: AbstractControl;
  /**
   * Prefix of the translation keys of the field labels, such as `employees.fields.`, to name the
   * refused fields in the toast; a field named `departmentId` takes the label of `department`.
   */
  readonly labelPrefix?: string;
}

/**
 * The error of a form's request: a toast that stays until it is closed, so it is seen wherever the
 * form is scrolled, and the message of each refused field under that field.
 */
@Injectable({ providedIn: 'root' })
export class FormErrorToast {
  private readonly notifier = inject(Notifier);
  private readonly translate = inject(TranslateService);

  show(error: unknown, options: FormErrorOptions = {}): void {
    const fields = options.form === undefined ? [] : markServerErrors(error, options.form);
    const parts = [this.translateKey(getErrorKey(error))];
    const prefix = options.labelPrefix;
    if (prefix !== undefined && fields.length > 0) {
      const labels = fields.map((field) => this.translateKey(prefix + field.replace(/Id$/, '')));
      parts.push(`${this.translateKey('errors.fieldsToCheck')} ${labels.join(', ')}.`);
    }
    this.notifier.showUntilClosed(parts.join(' '));
  }

  /** A message of the form itself, by translation key, such as a check made before sending. */
  showKey(key: string): void {
    this.notifier.showUntilClosed(this.translateKey(key));
  }

  private translateKey(key: string): string {
    return String(this.translate.instant(key));
  }
}
