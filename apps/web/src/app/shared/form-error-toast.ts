import { Injectable, inject } from '@angular/core';
import type { AbstractControl } from '@angular/forms';
import { TranslateService } from '@ngx-translate/core';
import { getErrorKey } from '@app/core/api/api-error';
import { Notifier } from '@app/core/ui/notifier';
import { markServerErrors } from './form-error';

export interface FormErrorOptions {
  readonly form?: AbstractControl;
  readonly labelPrefix?: string;
}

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

  showKey(key: string): void {
    this.notifier.showUntilClosed(this.translateKey(key));
  }

  private translateKey(key: string): string {
    return String(this.translate.instant(key));
  }
}
