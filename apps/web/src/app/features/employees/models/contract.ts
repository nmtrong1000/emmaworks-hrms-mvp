import type { ValidatorFn } from '@angular/forms';
import { CONTRACT_CHANGE_ACTIONS } from '@app/core/api/enums';
import type { components } from '@app/core/api/schema';
import { fromDay, toDay } from '@app/core/ui/day-date-adapter';
import type { StatusTone } from '@app/shared/components/status-chip';
import type { AllowanceType } from '@app/shared/models/allowance-type';
import type { Employee } from './employee';

type Schemas = components['schemas'];

export type Contract = Schemas['ContractDto'];
export type ContractListItem = Schemas['ContractListItemDto'];
/** What a list of the contracts of one employee shows. */
export type ContractSummary = Pick<
  ContractListItem,
  'id' | 'number' | 'type' | 'startDate' | 'effectiveEndDate' | 'status' | 'isSigned'
>;
export type ContractEmployee = Schemas['ContractEmployeeDto'];
export type ContractAppendix = Schemas['ContractAppendixDto'];
export type ContractTerms = Schemas['ContractTermsDto'];
export type ContractForm = Schemas['ContractFormDto'];
export type AppendixForm = Schemas['SaveAppendixDto'];
export type SaveContractTerms = Pick<ContractForm, 'jobTitle' | 'salary' | 'allowances'>;
export type ContractStatus = Schemas['ContractStatus'];
export type ContractException = Schemas['ContractException'];
export type ProbationJobGroup = Schemas['ProbationJobGroup'];
export type ContractChangeInput = Schemas['ContractChangeInputDto'];
export type ProfileContractChange = Schemas['ProfileContractChangeDto'];
type SignedCopyContentType = Schemas['CreateSignedCopyUploadDto']['contentType'];

/** `direct` changes at once, `request` asks a Manager. */
export type ContractsMode = 'direct' | 'request' | 'view';

/** What an employee of before the contracts brings along. */
export interface ContractHistory {
  readonly officialStartDate: string | null;
  readonly priorDefiniteTerms: number;
}

export interface ChosenSignedCopy {
  readonly file: File;
  readonly contentType: SignedCopyContentType;
}

export type SignedCopySelection =
  | { readonly kind: 'none' }
  | { readonly kind: 'chosen'; readonly signedCopy: ChosenSignedCopy }
  | { readonly kind: 'refused'; readonly errorKey: string };

interface ActionOnContract<Kind> {
  readonly kind: Kind;
  readonly contract: Contract;
}

interface ActionOnAppendix<Kind> extends ActionOnContract<Kind> {
  readonly appendix: ContractAppendix;
}

/** Null `appendix`: the signed copy of the contract itself. */
interface ActionOnSignedCopy<Kind> extends ActionOnContract<Kind> {
  readonly appendix: ContractAppendix | null;
}

export type DeleteAction =
  | ActionOnContract<'DELETE_CONTRACT'>
  | ActionOnAppendix<'DELETE_APPENDIX'>
  | ActionOnSignedCopy<'DELETE_SIGNED_COPY'>;

export type PaperAction =
  | ActionOnContract<'ADD_APPENDIX'>
  | ActionOnAppendix<'UPDATE_APPENDIX'>
  | ActionOnSignedCopy<'ADD_SIGNED_COPY'>
  | DeleteAction;

export const CONTRACT_STATUS_TONE: Readonly<Record<ContractStatus, StatusTone>> = {
  UPCOMING: 'pending',
  IN_EFFECT: 'approved',
  ENDED: 'cancelled',
};

/** The same rules as the signed copy DTOs in the API. */
const SIGNED_COPY_CONTENT_TYPES: Readonly<Partial<Record<string, SignedCopyContentType>>> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};
const SIGNED_COPY_MAX_BYTES = 10 * 1024 * 1024;
export const SIGNED_COPY_ACCEPT = Object.keys(SIGNED_COPY_CONTENT_TYPES)
  .map((extension) => `.${extension}`)
  .join(',');

/** The same rule as SaveContractTermsDto in the API. */
const AMOUNT_PATTERN = /^[1-9]\d{0,11}$/;

export function selectSignedCopy(file: File | null): SignedCopySelection {
  if (file === null) {
    return { kind: 'none' };
  }
  const extension = /\.([^.]+)$/.exec(file.name)?.[1].toLowerCase() ?? '';
  const contentType = SIGNED_COPY_CONTENT_TYPES[extension];
  if (contentType === undefined) {
    return { kind: 'refused', errorKey: 'employees.contracts.signedCopyType' };
  }
  return file.size > SIGNED_COPY_MAX_BYTES
    ? { kind: 'refused', errorKey: 'validation.fileSize' }
    : { kind: 'chosen', signedCopy: { file, contentType } };
}

/** Accepts thousands separators: "12.000.000" is 12000000. */
export function readAmount(text: string): string {
  return text.replace(/[.,\s]/g, '');
}

export const validateAmount: ValidatorFn = (control) => {
  const value: unknown = control.value;
  return typeof value !== 'string' || value === '' || AMOUNT_PATTERN.test(readAmount(value))
    ? null
    : { amount: true };
};

/** The day after the latest contract, or the first day of work; null when neither tells. */
export function suggestStartDate(
  employee: Pick<Employee, 'startDate' | 'needsFirstContract'>,
  contracts: readonly Pick<ContractSummary, 'effectiveEndDate'>[],
): string | null {
  const latest = contracts.at(0);
  if (latest === undefined) {
    return employee.needsFirstContract ? null : employee.startDate;
  }
  if (latest.effectiveEndDate === null) {
    return null;
  }
  const next = fromDay(latest.effectiveEndDate);
  next.setDate(next.getDate() + 1);
  return toDay(next);
}

/** The types in use, and those the terms already have. */
export function listOfferedTypes(
  types: readonly AllowanceType[],
  terms: ContractTerms | null,
): AllowanceType[] {
  const usedIds = (terms?.allowances ?? []).map(({ allowanceTypeId }) => allowanceTypeId);
  return types.filter(({ id, active }) => active || usedIds.includes(id));
}

export function listPaperActions(
  contract: Contract,
  appendix: ContractAppendix | null,
): PaperAction[] {
  const isSigned = (appendix ?? contract).signedCopy !== null;
  const signedCopyAction: PaperAction = {
    kind: isSigned
      ? CONTRACT_CHANGE_ACTIONS.DELETE_SIGNED_COPY
      : CONTRACT_CHANGE_ACTIONS.ADD_SIGNED_COPY,
    contract,
    appendix,
  };
  if (appendix !== null) {
    return isSigned
      ? [signedCopyAction]
      : [
          signedCopyAction,
          { kind: CONTRACT_CHANGE_ACTIONS.UPDATE_APPENDIX, contract, appendix },
          { kind: CONTRACT_CHANGE_ACTIONS.DELETE_APPENDIX, contract, appendix },
        ];
  }
  const canDelete = !isSigned && contract.appendices.length === 0;
  // An unsigned contract is edited itself, and an unsigned appendix comes before a new one.
  const canAddAppendix =
    isSigned && contract.appendices.every(({ signedCopy }) => signedCopy !== null);
  return [
    signedCopyAction,
    ...(canAddAppendix ? [{ kind: CONTRACT_CHANGE_ACTIONS.ADD_APPENDIX, contract }] : []),
    ...(canDelete ? [{ kind: CONTRACT_CHANGE_ACTIONS.DELETE_CONTRACT, contract }] : []),
  ];
}

/** The id of the contract or appendix whose terms apply today; null when none does. */
export function findPaperInEffect(contract: Contract, today: string): string | null {
  if (contract.status !== 'IN_EFFECT') {
    return null;
  }
  const started = contract.appendices
    .filter(({ effectiveFrom }) => effectiveFrom <= today)
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return started.at(0)?.id ?? contract.id;
}
