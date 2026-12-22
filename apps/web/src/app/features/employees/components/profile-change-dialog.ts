import { CONTRACT_TYPES, GENDERS } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { Busy } from '@app/shared/directives/busy';
import { ApiClient } from '@app/core/api/api-client';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { createDialogConfig } from '@app/core/ui/notifier';
import { email, required } from '@app/shared/validators';
import type { Department } from '@app/shared/models/department';
import type { Position } from '@app/shared/models/position';
import type { Shift } from '@app/shared/models/shift';
import {
  DocumentUploadDialog,
  type DocumentUploadDialogData,
} from '@app/features/employees/components/document-upload-dialog';
import {
  IdentityBankFields,
  createIdentityBankGroup,
  readIdentityBank,
  writeIdentityBank,
} from '@app/features/employees/components/identity-bank-fields';
import {
  EMPLOYEE_CODE_PATTERN,
  type ContractType,
  type Employee,
  type Gender,
  PHONE_PATTERN,
  type ProfileChangeInput,
} from '@app/features/employees/models/employee';
import type {
  ChosenDocument,
  EmployeeDocument,
} from '@app/features/employees/models/employee-document';
import type { ProfileChangeRequest } from '@app/features/employees/models/profile-change-request';
import { DocumentsStore } from '@app/features/employees/services/documents-store';

/** The same limit as CreateProfileChangeRequestDto in the API. */
const MAX_ADDED_DOCUMENTS = 10;

/** What only HR users and Managers may ask to change. */
export interface WorkChoices {
  readonly departments: readonly Department[];
  readonly positions: readonly Position[];
  readonly shifts: readonly Shift[];
  readonly documents: readonly EmployeeDocument[];
  readonly today: string;
}

export interface ProfileChangeDialogData {
  readonly profile: Employee;
  readonly work: WorkChoices | null;
}

function toText(value: string): string | null {
  return value.trim() === '' ? null : value.trim();
}

@Component({
  selector: 'app-profile-change-dialog',
  host: { class: 'dialog-large' },
  imports: [
    Busy,
    ServerError,
    IdentityBankFields,
    MatButtonModule,
    MatCheckboxModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    TranslatePipe,
  ],
  templateUrl: './profile-change-dialog.html',
  styleUrl: './profile-change-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileChangeDialog {
  private readonly data = inject<ProfileChangeDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef =
    inject<MatDialogRef<ProfileChangeDialog, ProfileChangeRequest>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly documents = inject(DocumentsStore);
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly genders = Object.values(GENDERS);
  protected readonly contractTypes = Object.values(CONTRACT_TYPES);
  protected readonly probation = CONTRACT_TYPES.PROBATION;
  protected readonly maxAdded = MAX_ADDED_DOCUMENTS;
  protected readonly work = this.data.work;
  protected readonly minShiftDate = this.work === null ? null : fromDay(this.work.today);
  protected readonly busy = signal(false);
  protected readonly added = signal<readonly ChosenDocument[]>([]);
  protected readonly deletedIds = signal<readonly string[]>([]);

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    code: [this.data.profile.code, [required, Validators.pattern(EMPLOYEE_CODE_PATTERN)]],
    fullName: [this.data.profile.fullName, [required, Validators.maxLength(100)]],
    workEmail: [this.data.profile.workEmail, [required, email, Validators.maxLength(254)]],
    departmentId: [this.data.profile.departmentId],
    positionId: [this.data.profile.positionId],
    dateOfBirth: this.formBuilder.control<Date | null>(
      this.data.profile.dateOfBirth === null ? null : fromDay(this.data.profile.dateOfBirth),
    ),
    gender: this.formBuilder.control<Gender | ''>(this.data.profile.gender ?? ''),
    phone: [this.data.profile.phone ?? '', Validators.pattern(PHONE_PATTERN)],
    address: [this.data.profile.address ?? '', Validators.maxLength(255)],
    identityBank: createIdentityBankGroup(this.formBuilder),
    startDate: this.formBuilder.control<Date | null>(
      fromDay(this.data.profile.startDate),
      required,
    ),
    contractType: this.formBuilder.control<ContractType>(this.data.profile.contractType),
    officialStartDate: this.formBuilder.control<Date | null>(
      this.data.profile.officialStartDate === null
        ? null
        : fromDay(this.data.profile.officialStartDate),
    ),
    shiftId: [''],
    effectiveFrom: this.formBuilder.control<Date | null>(
      { value: this.minShiftDate, disabled: true },
      required,
    ),
  });

  constructor() {
    this.form.controls.identityBank.setValue(writeIdentityBank(this.data.profile));
    // The date counts only with a new shift.
    this.form.controls.shiftId.valueChanges.pipe(takeUntilDestroyed()).subscribe((shiftId) => {
      if (shiftId === '') {
        this.form.controls.effectiveFrom.disable();
      } else {
        this.form.controls.effectiveFrom.enable();
      }
    });
  }

  protected addDocument(): void {
    this.dialog.open<DocumentUploadDialog, DocumentUploadDialogData, true>(
      DocumentUploadDialog,
      createDialogConfig(
        {
          title: 'employees.profile.addDocument',
          confirm: 'common.actions.add',
          // Sent with the request, so closing this form leaves no file behind.
          save: (document) => {
            this.added.update((added) => [...added, document]);
            return of(true);
          },
        },
        this.injector,
      ),
    );
  }

  protected removeAdded(document: ChosenDocument): void {
    this.added.update((added) => added.filter((item) => item !== document));
  }

  protected markDeleted(documentId: string, isDeleted: boolean): void {
    this.deletedIds.update((ids) =>
      isDeleted ? [...ids, documentId] : ids.filter((id) => id !== documentId),
    );
  }

  protected submit(): void {
    if (this.form.invalid || this.busy()) {
      this.form.markAllAsTouched();
      return;
    }
    const changes = this.listChanges();
    if (Object.keys(changes).length === 0 && this.added().length === 0) {
      this.errorToast.showKey('errors.EMPLOYEES_CHANGE_REQUEST_EMPTY');
      return;
    }
    this.busy.set(true);
    this.addUploads(changes)
      .pipe(
        switchMap((body) => this.api.post('/me/profile-change-requests', body)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (request) => {
          this.dialogRef.close(request);
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.fields.' });
        },
      });
  }

  private addUploads(changes: ProfileChangeInput): Observable<ProfileChangeInput> {
    const added = this.added();
    return added.length === 0
      ? of(changes)
      : forkJoin(added.map((document) => this.documents.uploadProposed(document))).pipe(
          map((addDocuments) => ({ ...changes, addDocuments })),
        );
  }

  private listChanges(): ProfileChangeInput {
    const value = this.form.getRawValue();
    // A gender cannot be taken away: an empty one is no change.
    const proposed: Omit<ProfileChangeInput, 'shift' | 'addDocuments' | 'deleteDocumentIds'> = {
      dateOfBirth: value.dateOfBirth === null ? null : toDay(value.dateOfBirth),
      ...(value.gender === '' ? {} : { gender: value.gender }),
      phone: toText(value.phone),
      address: toText(value.address),
      ...readIdentityBank(value.identityBank),
      ...(this.work !== null && value.startDate !== null
        ? {
            code: value.code.trim(),
            fullName: value.fullName.trim(),
            workEmail: value.workEmail.trim().toLowerCase(),
            departmentId: value.departmentId,
            positionId: value.positionId,
            startDate: toDay(value.startDate),
            contractType: value.contractType,
            officialStartDate:
              value.contractType === CONTRACT_TYPES.PROBATION || value.officialStartDate === null
                ? null
                : toDay(value.officialStartDate),
          }
        : {}),
    };
    const profile = this.data.profile;
    const changes: Record<string, string | null> = {};
    for (const [field, newValue] of Object.entries(proposed)) {
      const oldValue: unknown = Reflect.get(profile, field);
      if (oldValue !== newValue) {
        changes[field] = newValue;
      }
    }
    return {
      ...changes,
      ...(value.shiftId === '' || value.effectiveFrom === null
        ? {}
        : { shift: { shiftId: value.shiftId, effectiveFrom: toDay(value.effectiveFrom) } }),
      ...(this.deletedIds().length === 0 ? {} : { deleteDocumentIds: [...this.deletedIds()] }),
    };
  }
}
