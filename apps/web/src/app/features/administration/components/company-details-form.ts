import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type OnInit,
  inject,
  input,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { TranslatePipe } from '@ngx-translate/core';
import { ApiClient } from '@app/core/api/api-client';
import { Notifier } from '@app/core/ui/notifier';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { requiredText } from '@app/shared/validators';
import {
  COMPANY_FIELDS,
  type CompanyDetails,
  TAX_CODE_PATTERN,
} from '@app/features/administration/models/company-details';

@Component({
  selector: 'app-company-details-form',
  imports: [
    Busy,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    ReactiveFormsModule,
    ServerError,
    TranslatePipe,
  ],
  template: `
    <form class="form-card" [formGroup]="form" (ngSubmit)="save()">
      <div class="form-grid">
        @for (field of fields; track field.name) {
          @let control = form.controls[field.name];
          <mat-form-field
            appearance="outline"
            [class.span-2]="field.name === 'name'"
            [class.whole-row]="field.name === 'address'"
          >
            <mat-label>{{ 'administration.company.fields.' + field.name | translate }}</mat-label>
            <input matInput [formControlName]="field.name" [maxlength]="field.maxLength" />
            @if (control.hasError('required')) {
              <mat-error>{{ 'validation.required' | translate }}</mat-error>
            } @else if (control.hasError('pattern')) {
              <mat-error>{{ 'administration.company.taxCodeFormat' | translate }}</mat-error>
            }
            <mat-error [appServerError]="control" />
          </mat-form-field>
        }
      </div>
      <div class="form-actions">
        <button mat-flat-button type="submit" [appBusy]="busy()" [disabled]="busy()">
          {{ 'common.actions.save' | translate }}
        </button>
      </div>
    </form>
  `,
  styles: `
    .whole-row {
      grid-column: 1 / -1;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompanyDetailsForm implements OnInit {
  readonly details = input.required<CompanyDetails>();

  private readonly api = inject(ApiClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);
  private readonly notifier = inject(Notifier);

  protected readonly fields = COMPANY_FIELDS;
  protected readonly busy = signal(false);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: ['', requiredText],
    taxCode: ['', [requiredText, Validators.pattern(TAX_CODE_PATTERN)]],
    address: ['', requiredText],
    legalRepresentative: ['', requiredText],
    legalRepresentativeTitle: ['', requiredText],
  });

  ngOnInit(): void {
    const details = this.details();
    for (const { name } of COMPANY_FIELDS) {
      this.form.controls[name].setValue(details[name] ?? '');
    }
  }

  protected save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.busy.set(true);
    this.api
      .patch('/administration/company-details', this.form.getRawValue())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          this.notifier.show('administration.company.saved');
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, {
            form: this.form,
            labelPrefix: 'administration.company.fields.',
          });
        },
      });
  }
}
