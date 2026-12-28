import type { AuditLogEntry } from './account';

type EntityType = AuditLogEntry['entityType'];

/** The texts of the codes a field holds; the key of a text is this and the code. */
const FIELD_TEXTS: Readonly<Partial<Record<string, string>>> = {
  cancelCause: 'enums.LeaveCancelCause',
  contractChange: 'enums.ContractChangeAction',
  contractType: 'enums.ContractType',
  endHalf: 'enums.DayHalf',
  entryType: 'administration.calendar.types',
  gender: 'enums.Gender',
  language: 'enums.Language',
  legalException: 'enums.ContractException',
  probationJobGroup: 'enums.ProbationJobGroup',
  role: 'enums.Role',
  source: 'enums.LeaveEntitlementSource',
  startHalf: 'enums.DayHalf',
  templateKind: 'enums.ContractTemplateKind',
};

const STATUS_TEXTS: Readonly<Partial<Record<EntityType, string>>> = {
  CORRECTION_REQUEST: 'enums.CorrectionRequestStatus',
  EMPLOYEE: 'enums.EmployeeStatus',
  LEAVE_REQUEST: 'enums.LeaveRequestStatus',
  OVERTIME_REQUEST: 'enums.OvertimeRequestStatus',
  PROFILE_CHANGE_REQUEST: 'enums.ProfileChangeRequestStatus',
  USER_ACCOUNT: 'enums.AccountStatus',
};

/** The key of the text of a value that is a code; null for a value shown as it is. */
export function getAuditValueKey(
  entityType: EntityType,
  field: string,
  value: string | number | boolean,
): string | null {
  if (typeof value === 'boolean') {
    return value ? 'administration.auditLog.yes' : 'administration.auditLog.no';
  }
  const texts = field === 'status' ? STATUS_TEXTS[entityType] : FIELD_TEXTS[field];
  return texts === undefined ? null : `${texts}.${String(value)}`;
}
