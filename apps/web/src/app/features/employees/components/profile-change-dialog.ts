import { DOCUMENT_TYPES, GENDERS } from '@app/core/api/enums';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import { type Observable, forkJoin, map, of, switchMap } from 'rxjs';
import { FilePicker } from '@app/shared/components/file-picker';
import { Busy } from '@app/shared/directives/busy';
import { ApiClient } from '@app/core/api/api-client';
import { FormErrorToast } from '@app/shared/form-error-toast';
import { ServerError } from '@app/shared/directives/server-error';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { email, required } from '@app/shared/validators';
import type { Department } from '@app/shared/models/department';
import type { Position } from '@app/shared/models/position';
import type { Shift } from '@app/shared/models/shift';
import {
  IdentityBankFields,
  createIdentityBankGroup,
  readIdentityBank,
  writeIdentityBank,
} from '@app/features/employees/components/identity-bank-fields';
import {
  EMPLOYEE_CODE_PATTERN,
  type Employee,
  type Gender,
  PHONE_PATTERN,
  type ProfileChangeInput,
} from '@app/features/employees/models/employee';
import {
  type ChosenDocument,
  PROOF_ACCEPT,
  checkProofFile,
  formatFileSize,
  getDocumentContentType,
} from '@app/features/employees/models/employee-document';
import { DocumentsStore } from '@app/features/employees/services/documents-store';

const SAVED_AT_ONCE: ReadonlySet<string> = new Set(['phone', 'address']);
const ID_CARD_FIELDS: ReadonlySet<string> = new Set([
  'dateOfBirth',
  'gender',
  'nationalIdNumber',
  'nationalIdIssueDate',
  'nationalIdIssuePlace',
]);

type CardSide = 'idFront' | 'idBack';
const CARD_SIDES: readonly CardSide[] = ['idFront', 'idBack'];

/** What only HR users and Managers may ask to change. */
export interface WorkChoices {
  readonly departments: readonly Department[];
  readonly positions: readonly Position[];
  readonly shifts: readonly Shift[];
  readonly today: string;
}

export interface ProfileChangeDialogData {
  readonly profile: Employee;
  readonly work: WorkChoices | null;
  /** Only what is saved at once can change while a request waits. */
  readonly hasPending: boolean;
}

/** What was sent: some fields are saved at once, the rest waits for approval. */
export type ProfileChangeOutcome = 'saved' | 'submitted' | 'savedAndSubmitted';

function toText(value: string): string | null {
  return value.trim() === '' ? null : value.trim();
}

@Component({
  selector: 'app-profile-change-dialog',
  host: { class: 'dialog-large' },
  imports: [
    Busy,
    FilePicker,
    ServerError,
    IdentityBankFields,
    MatButtonModule,
    MatDatepickerModule,
    MatDialogModule,
    MatFormFieldModule,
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
    inject<MatDialogRef<ProfileChangeDialog, ProfileChangeOutcome>>(MatDialogRef);
  private readonly api = inject(ApiClient);
  private readonly documents = inject(DocumentsStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly genders = Object.values(GENDERS);
  protected readonly proofAccept = PROOF_ACCEPT;
  protected readonly work = this.data.work;
  protected readonly hasPending = this.data.hasPending;
  protected readonly minShiftDate = this.work === null ? null : fromDay(this.work.today);
  protected readonly busy = signal(false);
  private readonly proofFiles = signal<Partial<Record<CardSide, File>>>({});
  private readonly proofErrors = signal<Partial<Record<CardSide, string>>>({});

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
    shiftId: [''],
    effectiveFrom: this.formBuilder.control<Date | null>(
      { value: this.minShiftDate, disabled: true },
      required,
    ),
  });

  private readonly changes = toSignal(this.form.valueChanges.pipe(map(() => this.listChanges())), {
    initialValue: {},
  });
  private readonly changedFields = computed(() => Object.keys(this.changes()));
  protected readonly cardSides = computed(() =>
    this.changedFields().some((field) => ID_CARD_FIELDS.has(field)) ? CARD_SIDES : [],
  );
  private readonly changesAtOnce = computed(() =>
    this.changedFields().some((field) => SAVED_AT_ONCE.has(field)),
  );
  private readonly needsApproval = computed(() =>
    this.changedFields().some((field) => !SAVED_AT_ONCE.has(field)),
  );
  protected readonly savesAtOnce = computed(
    () => this.hasPending || (this.changesAtOnce() && !this.needsApproval()),
  );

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
    if (this.hasPending) {
      for (const [field, control] of Object.entries(this.form.controls)) {
        if (!SAVED_AT_ONCE.has(field)) {
          control.disable();
        }
      }
    }
  }

  protected chooseProof(side: CardSide, file: File): void {
    this.proofFiles.update((files) => ({ ...files, [side]: file }));
    this.proofErrors.update((errors) => ({
      ...errors,
      [side]: checkProofFile(file) ?? undefined,
    }));
  }

  protected getProofName(side: CardSide): string | null {
    const file = this.proofFiles()[side];
    return file === undefined ? null : `${file.name} · ${formatFileSize(file.size)}`;
  }

  protected getProofError(side: CardSide): string | null {
    return this.proofErrors()[side] ?? null;
  }

  protected submit(): void {
    if (this.busy()) {
      return;
    }
    const proofs = this.readProofs();
    if (this.form.invalid || proofs === null) {
      this.form.markAllAsTouched();
      return;
    }
    const needsApproval = this.needsApproval();
    const changesAtOnce = this.changesAtOnce();
    if (!needsApproval && !changesAtOnce) {
      this.errorToast.showKey('errors.EMPLOYEES_CHANGE_REQUEST_EMPTY');
      return;
    }
    this.busy.set(true);
    this.addUploads(this.listChanges(), proofs)
      .pipe(
        switchMap((body) => this.api.post('/me/profile-change-requests', body)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => {
          this.dialogRef.close(
            !needsApproval ? 'saved' : changesAtOnce ? 'savedAndSubmitted' : 'submitted',
          );
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.errorToast.show(error, { form: this.form, labelPrefix: 'employees.fields.' });
        },
      });
  }

  /** Null when a file that the changes need is missing or wrong. */
  private readProofs(): ChosenDocument[] | null {
    const needed = this.cardSides();
    const chosen = needed.flatMap((side): ChosenDocument[] => {
      const file = this.proofFiles()[side];
      const contentType = file === undefined ? null : getDocumentContentType(file.name);
      if (file === undefined || contentType === null) {
        this.proofErrors.update((errors) => ({ [side]: 'validation.required', ...errors }));
        return [];
      }
      return this.getProofError(side) === null
        ? [{ type: DOCUMENT_TYPES.ID_CARD_COPY, file, contentType }]
        : [];
    });
    return chosen.length === needed.length ? chosen : null;
  }

  private addUploads(
    changes: ProfileChangeInput,
    documents: readonly ChosenDocument[],
  ): Observable<ProfileChangeInput> {
    return documents.length === 0
      ? of(changes)
      : forkJoin(documents.map((document) => this.documents.uploadProposed(document))).pipe(
          map((addDocuments) => ({ ...changes, addDocuments })),
        );
  }

  private listChanges(): ProfileChangeInput {
    const value = this.form.getRawValue();
    // A gender cannot be taken away: an empty one is no change.
    const proposed: Omit<
      ProfileChangeInput,
      | 'shift'
      | 'addDocuments'
      | 'deleteDocumentIds'
      | 'contractChange'
      | 'officialStartDate'
      | 'priorDefiniteTerms'
    > = {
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
    };
  }
}
