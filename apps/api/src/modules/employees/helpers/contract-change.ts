import type { ColumnCipher } from '@api/common/crypto/column-cipher';
import { RequestValidationException } from '@api/common/http/validation';
import type { Prisma } from '@api/generated/prisma/client';
import {
  type ContractChange,
  ContractChangeAction,
  type ContractChangeInputDto,
  type KeptSignedCopy,
} from '@api/modules/contracts/dto/contract-change.dto';
import { CONTRACT_CHANGE_KEY } from './personal-details';

function requireField<T>(value: T | null | undefined, field: string): T {
  if (value === undefined || value === null) {
    throw new RequestValidationException([
      { field: `${CONTRACT_CHANGE_KEY}.${field}`, code: 'isNotEmpty' },
    ]);
  }
  return value;
}

/** `signedCopy` is the kept file of `input.signedCopy`. */
export function toContractChange(
  input: ContractChangeInputDto,
  signedCopy: KeptSignedCopy | null,
): ContractChange {
  const { action, appendixId = null } = input;
  if (action === ContractChangeAction.ADD_CONTRACT) {
    return { action, contract: requireField(input.contract, 'contract'), signedCopy };
  }
  const contractId = requireField(input.contractId, 'contractId');
  switch (action) {
    case ContractChangeAction.UPDATE_CONTRACT:
      return { action, contractId, contract: requireField(input.contract, 'contract'), signedCopy };
    case ContractChangeAction.DELETE_CONTRACT:
      return { action, contractId };
    case ContractChangeAction.ADD_APPENDIX:
      return { action, contractId, appendix: requireField(input.appendix, 'appendix'), signedCopy };
    case ContractChangeAction.UPDATE_APPENDIX:
      return {
        action,
        contractId,
        appendixId: requireField(appendixId, 'appendixId'),
        appendix: requireField(input.appendix, 'appendix'),
        signedCopy,
      };
    case ContractChangeAction.DELETE_APPENDIX:
      return { action, contractId, appendixId: requireField(appendixId, 'appendixId') };
    case ContractChangeAction.ADD_SIGNED_COPY:
      return { action, contractId, appendixId, signedCopy: requireField(signedCopy, 'signedCopy') };
    case ContractChangeAction.DELETE_SIGNED_COPY:
      return { action, contractId, appendixId };
  }
}

/** Encrypted as a whole: it holds the salary and the allowances. */
export function encryptContractChange(change: ContractChange, cipher: ColumnCipher): string {
  return cipher.encrypt(JSON.stringify(change));
}

// Only `encryptContractChange` writes the value, so the action tells its shape.
function isContractChange(value: unknown): value is ContractChange {
  return (
    typeof value === 'object' &&
    value !== null &&
    'action' in value &&
    Object.values<unknown>(ContractChangeAction).includes(value.action)
  );
}

export function readContractChange(
  stored: Prisma.JsonValue,
  cipher: ColumnCipher,
): ContractChange | null {
  if (typeof stored !== 'object' || stored === null || Array.isArray(stored)) {
    return null;
  }
  const encrypted = stored[CONTRACT_CHANGE_KEY];
  if (typeof encrypted !== 'string') {
    return null;
  }
  const change: unknown = JSON.parse(cipher.decrypt(encrypted));
  if (!isContractChange(change)) {
    throw new Error('A stored contract change is malformed');
  }
  return change;
}

export function getProposedSignedCopy(change: ContractChange | null): KeptSignedCopy | null {
  return change !== null && 'signedCopy' in change ? change.signedCopy : null;
}
