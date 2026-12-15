/** Business error codes of the Leave module (docs/conventions/API_DESIGN.md). */
export const LeaveErrorCode = {
  /** The annual leave request is larger than the available balance. */
  BALANCE_INSUFFICIENT: 'LEAVE_BALANCE_INSUFFICIENT',
  /** The profile has no gender or no official start date, so annual leave is not calculated. */
  ENTITLEMENT_NOT_CALCULATED: 'LEAVE_ENTITLEMENT_NOT_CALCULATED',
  /** Annual leave cannot be used on probation. */
  PROBATION_ANNUAL: 'LEAVE_PROBATION_ANNUAL',
  /** A request is sent on its start date at the latest. */
  SUBMITTED_TOO_LATE: 'LEAVE_SUBMITTED_TOO_LATE',
  /** The request shares a half day with another pending or approved request. */
  OVERLAP: 'LEAVE_OVERLAP',
  /** An annual leave request stays within one calendar year. */
  CROSSES_YEAR: 'LEAVE_CROSSES_YEAR',
  /** Annual leave can be requested for this year and the next only. */
  YEAR_NOT_OPEN: 'LEAVE_YEAR_NOT_OPEN',
  /** A request starts and ends on a working day. */
  NOT_WORKING_DAY: 'LEAVE_NOT_WORKING_DAY',
  /** The end is before the start, or a one-day request runs from afternoon to morning. */
  INVALID_PERIOD: 'LEAVE_INVALID_PERIOD',
  /** The request is before the employee's start date. */
  NOT_EMPLOYED: 'LEAVE_NOT_EMPLOYED',
  /** The request is longer than its type allows. */
  MAX_DAYS_EXCEEDED: 'LEAVE_MAX_DAYS_EXCEEDED',
  /** The leave type is deactivated. */
  TYPE_INACTIVE: 'LEAVE_TYPE_INACTIVE',
  /** Annual leave has no maximum per request, and a maximum is more than 0 days. */
  TYPE_INVALID_MAX_DAYS: 'LEAVE_TYPE_INVALID_MAX_DAYS',
  /** Annual leave cannot be deactivated. */
  TYPE_ANNUAL_ALWAYS_ACTIVE: 'LEAVE_TYPE_ANNUAL_ALWAYS_ACTIVE',
  /** Only annual leave has a balance rule. */
  TYPE_BALANCE_RULE_NOT_ALLOWED: 'LEAVE_TYPE_BALANCE_RULE_NOT_ALLOWED',
  /** A balance rule has 0 days, two steps for the same gender and service, or no step from 1 year for a gender. */
  TYPE_BALANCE_RULE_INVALID: 'LEAVE_TYPE_BALANCE_RULE_INVALID',
  /** The request was already approved, rejected or cancelled. */
  NOT_PENDING: 'LEAVE_NOT_PENDING',
  /** The request cannot be cancelled: it is closed, or it has started and only HR cancels it. */
  NOT_CANCELLABLE: 'LEAVE_NOT_CANCELLABLE',
  /** HR decides on their own request only as the only active HR user. */
  OWN_REQUEST: 'LEAVE_OWN_REQUEST',
  /** The opening balance cannot change once the employee has sent a leave request. */
  OPENING_BALANCE_LOCKED: 'LEAVE_OPENING_BALANCE_LOCKED',
  /** An employee on probation has no annual leave, so no opening balance. */
  OPENING_BALANCE_ON_PROBATION: 'LEAVE_OPENING_BALANCE_ON_PROBATION',
  /** The leave type does not accept attachments. */
  ATTACHMENTS_NOT_ALLOWED: 'LEAVE_ATTACHMENTS_NOT_ALLOWED',
  /** The file is missing, too large or of a type that is not allowed. */
  ATTACHMENT_INVALID: 'LEAVE_ATTACHMENT_INVALID',
  /** Attachments are added until the last day of the request, and not to a closed one. */
  REQUEST_ENDED: 'LEAVE_REQUEST_ENDED',
} as const;
export type LeaveErrorCode = (typeof LeaveErrorCode)[keyof typeof LeaveErrorCode];
