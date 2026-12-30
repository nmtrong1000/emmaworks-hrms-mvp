import { BusinessException } from '@api/common/http/http-exception.filter';
import { DocumentType } from '@api/generated/prisma/enums';
import type { CreateDocumentDto } from '@api/modules/employees/dto/employee-document.dto';
import { EmployeesErrorCode } from '@api/modules/employees/employees.errors';
import { type ProfileChange, type ProfileChangeField, listGivenFields } from './personal-details';

type ProposedFile = Pick<CreateDocumentDto, 'type' | 'fileName'>;

const SAVED_AT_ONCE: ReadonlySet<ProfileChangeField> = new Set(['phone', 'address']);

const BANK_FIELDS: ReadonlySet<ProfileChangeField> = new Set([
  'bankName',
  'bankAccountNumber',
  'bankAccountHolder',
]);

const ID_CARD_FIELDS: ReadonlySet<ProfileChangeField> = new Set([
  'dateOfBirth',
  'gender',
  'nationalIdNumber',
  'nationalIdIssueDate',
  'nationalIdIssuePlace',
]);

// The front and the back of the card.
const ID_CARD_SIDES = 2;

const PROOF_FILE_NAME = /\.(pdf|jpg|jpeg|png)$/i;

export function splitByApproval(change: ProfileChange): {
  readonly atOnce: ProfileChange;
  readonly toApprove: ProfileChange;
} {
  const atOnce: ProfileChange = {};
  const toApprove: ProfileChange = {};
  for (const field of listGivenFields(change)) {
    Object.assign(SAVED_AT_ONCE.has(field) ? atOnce : toApprove, { [field]: change[field] });
  }
  return { atOnce, toApprove };
}

export function refuseMissingIdCard(change: ProfileChange, files: readonly ProposedFile[]): void {
  const sides = files.filter(
    ({ type, fileName }) => type === DocumentType.ID_CARD_COPY && PROOF_FILE_NAME.test(fileName),
  );
  if (
    listGivenFields(change).some((field) => ID_CARD_FIELDS.has(field)) &&
    sides.length < ID_CARD_SIDES
  ) {
    throw new BusinessException(
      EmployeesErrorCode.CHANGE_REQUEST_PROOF_MISSING,
      'The request needs both sides of the ID card',
    );
  }
}

/** An Employee asks to change only their bank account and what is on the ID card, with copies of the card. */
export function isAllowedForEmployee(
  change: ProfileChange,
  files: readonly ProposedFile[],
): boolean {
  const fields = listGivenFields(change);
  return (
    fields.every((field) => ID_CARD_FIELDS.has(field) || BANK_FIELDS.has(field)) &&
    files.every(({ type }) => type === DocumentType.ID_CARD_COPY) &&
    (files.length === 0 || fields.some((field) => ID_CARD_FIELDS.has(field)))
  );
}
