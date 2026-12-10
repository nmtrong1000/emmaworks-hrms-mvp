/** Business error codes of the Administration module (docs/conventions/API_DESIGN.md). */
export const AdministrationErrorCode = {
  /** Admin tried to deactivate or change the role of their own account. */
  OWN_ACCOUNT: 'ADMINISTRATION_OWN_ACCOUNT',
  /** The account of a resigned employee cannot be activated or changed. */
  ACCOUNT_CLOSED: 'ADMINISTRATION_ACCOUNT_CLOSED',
  /** The action needs an active account. */
  ACCOUNT_NOT_ACTIVE: 'ADMINISTRATION_ACCOUNT_NOT_ACTIVE',
  /** A role changes only between HR and Employee. */
  ROLE_CHANGE_NOT_ALLOWED: 'ADMINISTRATION_ROLE_CHANGE_NOT_ALLOWED',
  /** The user has already set their own password. */
  INVITATION_ACCEPTED: 'ADMINISTRATION_INVITATION_ACCEPTED',
  /** The account was created but the invitation email could not be sent; resend it. */
  INVITATION_NOT_SENT: 'ADMINISTRATION_INVITATION_NOT_SENT',
  /** A working calendar entry shares a day with another one. */
  CALENDAR_ENTRY_OVERLAP: 'ADMINISTRATION_CALENDAR_ENTRY_OVERLAP',
  /** A working calendar entry ends before it starts. */
  CALENDAR_ENTRY_ENDS_BEFORE_START: 'ADMINISTRATION_CALENDAR_ENTRY_ENDS_BEFORE_START',
  /** A make-up working day is one Saturday or Sunday. */
  WORKING_DAY_NOT_WEEKEND: 'ADMINISTRATION_WORKING_DAY_NOT_WEEKEND',
} as const;
export type AdministrationErrorCode =
  (typeof AdministrationErrorCode)[keyof typeof AdministrationErrorCode];
