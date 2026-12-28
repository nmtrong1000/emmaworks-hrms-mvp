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
import {
  type AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TranslatePipe } from '@ngx-translate/core';
import {
  EMPTY,
  type Observable,
  catchError,
  distinctUntilChanged,
  filter,
  map,
  startWith,
  switchMap,
} from 'rxjs';
import { ApiError } from '@app/core/api/api-error';
import { CONTRACT_EXCEPTIONS, CONTRACT_TYPES, PROBATION_JOB_GROUPS } from '@app/core/api/enums';
import { getCompanyToday } from '@app/core/i18n/date-format';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import { Busy } from '@app/shared/directives/busy';
import { ServerError } from '@app/shared/directives/server-error';
import { FormErrorToast } from '@app/shared/form-error-toast';
import type { AllowanceType } from '@app/shared/models/allowance-type';
import { required } from '@app/shared/validators';
import {
  ContractTermsFields,
  createTermsGroup,
  readTerms,
} from '@app/features/employees/components/contract-terms-fields';
import { SignedCopyPicker } from '@app/features/employees/components/signed-copy-picker';
import type {
  ChosenSignedCopy,
  Contract,
  ContractException,
  ContractForm as ContractFormValue,
  ContractHistory,
  ProbationJobGroup,
  SignedCopySelection,
} from '@app/features/employees/models/contract';
import type { ContractType, Employee } from '@app/features/employees/models/employee';
import { ContractsStore } from '@app/features/employees/services/contracts-store';

export interface ContractInput {
  readonly contract: ContractFormValue;
  readonly history: ContractHistory | null;
  readonly signedCopy: ChosenSignedCopy | null;
}

/** The same rule as ContractHistoryDto in the API. */
const PRIOR_TERMS_PATTERN = /^(\d|10)$/;

function setRequired(control: AbstractControl, isRequired: boolean): void {
  control.setValidators(isRequired ? required : null);
  control.updateValueAndValidity({ emitEvent: false });
}

function setEnabled(control: AbstractControl, isEnabled: boolean): void {
  if (isEnabled) {
    control.enable({ emitEvent: false });
  } else {
    control.disable({ emitEvent: false });
  }
}

@Component({
  selector: 'app-contract-form',
  imports: [
    Busy,
    ContractTermsFields,
    MatButtonModule,
    MatDatepickerModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    ReactiveFormsModule,
    SignedCopyPicker,
    ServerError,
    TranslatePipe,
  ],
  templateUrl: './contract-form.html',
  styleUrl: './contract-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContractForm implements OnInit {
  /** Null for a new contract. */
  readonly contract = input<Contract | null>(null);
  /** The employee of a new contract. */
  readonly employee = input<Employee | null>(null);
  /** Filled in for a new contract. */
  readonly suggestedStart = input<string | null>(null);
  readonly allowanceTypes = input.required<readonly AllowanceType[]>();
  /** Whether saving asks a Manager; the signed copy then comes along. */
  readonly isRequest = input(false);
  readonly disabled = input(false);
  readonly save = input.required<(input: ContractInput) => Observable<unknown>>();

  private readonly store = inject(ContractsStore);
  private readonly destroyRef = inject(DestroyRef);
  private readonly errorToast = inject(FormErrorToast);

  protected readonly types = Object.values(CONTRACT_TYPES);
  protected readonly exceptions = Object.values(CONTRACT_EXCEPTIONS);
  protected readonly jobGroups = Object.values(PROBATION_JOB_GROUPS);
  protected readonly busy = signal(false);
  protected readonly signedCopy = signal<SignedCopySelection>({ kind: 'none' });
  private proposedNumber = '';

  private readonly formBuilder = inject(NonNullableFormBuilder);
  protected readonly form = this.formBuilder.group({
    number: ['', [required, Validators.maxLength(50)]],
    type: this.formBuilder.control<ContractType | ''>('', required),
    startDate: this.formBuilder.control<Date | null>(null, required),
    endDate: this.formBuilder.control<Date | null>(null, required),
    probationJobGroup: this.formBuilder.control<ProbationJobGroup | null>(null),
    legalException: this.formBuilder.control<ContractException | null>(null),
    officialStartDate: this.formBuilder.control<Date | null>(null),
    priorDefiniteTerms: ['0', [required, Validators.pattern(PRIOR_TERMS_PATTERN)]],
    terms: createTermsGroup(this.formBuilder, null),
  });

  ngOnInit(): void {
    const contract = this.contract();
    const employee = this.employee();
    if (contract !== null) {
      this.fill(contract);
    } else if (employee !== null) {
      const start = this.suggestedStart();
      this.form.patchValue({
        startDate: start === null ? null : fromDay(start),
        officialStartDate:
          employee.officialStartDate === null ? null : fromDay(employee.officialStartDate),
        priorDefiniteTerms: String(employee.priorDefiniteTerms),
        terms: { jobTitle: employee.positionName },
      });
    }
    this.form.valueChanges
      .pipe(startWith(null), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.adaptToType();
      });
    if (contract === null) {
      this.proposeNumbers();
    }
  }

  /** The first contract of an employee of before the system. */
  protected needsHistory(): boolean {
    return this.contract() === null && this.employee()?.needsFirstContract === true;
  }

  protected submit(): void {
    const signedCopy = this.signedCopy();
    const value = this.form.getRawValue();
    if (
      this.form.invalid ||
      this.busy() ||
      this.disabled() ||
      signedCopy.kind === 'refused' ||
      value.type === '' ||
      value.startDate === null
    ) {
      this.form.markAllAsTouched();
      return;
    }
    const { controls } = this.form;
    const input: ContractInput = {
      contract: {
        number: value.number.trim(),
        type: value.type,
        startDate: toDay(value.startDate),
        endDate: controls.endDate.disabled || value.endDate === null ? null : toDay(value.endDate),
        probationJobGroup: controls.probationJobGroup.disabled ? null : value.probationJobGroup,
        legalException: controls.legalException.disabled ? null : value.legalException,
        ...readTerms(value.terms),
      },
      history: this.needsHistory()
        ? {
            officialStartDate:
              value.officialStartDate === null ? null : toDay(value.officialStartDate),
            priorDefiniteTerms: Number(value.priorDefiniteTerms),
          }
        : null,
      signedCopy: signedCopy.kind === 'chosen' ? signedCopy.signedCopy : null,
    };
    this.busy.set(true);
    this.save()(input)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.busy.set(false);
          const contract = this.contract();
          if (this.isRequest() && contract !== null) {
            // Nothing has changed until a Manager approves.
            this.fill(contract);
          }
        },
        error: (error: unknown) => {
          this.busy.set(false);
          this.showError(error, input.contract.probationJobGroup);
        },
      });
  }

  private fill(contract: Contract): void {
    this.form.setControl('terms', createTermsGroup(this.formBuilder, contract));
    this.form.patchValue({
      number: contract.number,
      type: contract.type,
      startDate: fromDay(contract.startDate),
      endDate: contract.endDate === null ? null : fromDay(contract.endDate),
      probationJobGroup: contract.probationJobGroup,
      legalException: contract.legalException,
    });
    this.signedCopy.set({ kind: 'none' });
  }

  /** The API names only the rule; the limit in the message depends on the job group. */
  private showError(error: unknown, jobGroup: ProbationJobGroup | null): void {
    if (
      error instanceof ApiError &&
      error.code === 'CONTRACTS_PROBATION_TOO_LONG' &&
      jobGroup !== null
    ) {
      const key = `employees.contracts.probationLimit.${jobGroup}`;
      this.form.controls.endDate.setErrors({ server: key });
      this.form.controls.endDate.markAsTouched();
      this.errorToast.showKey(key);
      return;
    }
    this.errorToast.show(error, {
      form: this.form,
      labelPrefix: 'employees.contracts.fields.',
    });
  }

  private adaptToType(): void {
    const { type, startDate, endDate, probationJobGroup, legalException, officialStartDate } =
      this.form.controls;
    const isProbation = type.value === CONTRACT_TYPES.PROBATION;
    setEnabled(endDate, type.value !== CONTRACT_TYPES.INDEFINITE_TERM);
    setEnabled(probationJobGroup, isProbation);
    setEnabled(legalException, type.value === CONTRACT_TYPES.DEFINITE_TERM);
    // A probation from before the job group was stored needs one only for new dates.
    const before = this.contract();
    const isUnchangedWithoutGroup =
      before?.type === type.value &&
      before.probationJobGroup === null &&
      startDate.value !== null &&
      endDate.value !== null &&
      toDay(startDate.value) === before.startDate &&
      toDay(endDate.value) === before.endDate;
    if (isProbation) {
      setRequired(probationJobGroup, !isUnchangedWithoutGroup);
    }
    if (this.needsHistory() && !officialStartDate.hasError('server')) {
      setRequired(officialStartDate, type.value !== '' && !isProbation);
    }
  }

  private proposeNumbers(): void {
    const { number, startDate } = this.form.controls;
    startDate.valueChanges
      .pipe(
        startWith(startDate.value),
        map((date) => date?.getFullYear() ?? Number(getCompanyToday().slice(0, 4))),
        // A date being typed passes through years such as 0202.
        filter((year) => year >= 2000 && year <= 2100),
        distinctUntilChanged(),
        switchMap((year) =>
          // Without a proposal the user types the number.
          this.store.getNextNumber(year).pipe(catchError(() => EMPTY)),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((proposed) => {
        if (number.value === this.proposedNumber) {
          number.setValue(proposed);
        }
        this.proposedNumber = proposed;
      });
  }
}
