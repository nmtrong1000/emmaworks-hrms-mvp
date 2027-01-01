export const PayrollErrorCode = {
  CUT_OFF_IN_PAST: 'PAYROLL_CUT_OFF_IN_PAST',
  LAST_RATE_SET: 'PAYROLL_LAST_RATE_SET',
  BEFORE_START_DATE: 'PAYROLL_BEFORE_START_DATE',
  NOT_EDITABLE: 'PAYROLL_NOT_EDITABLE',
} as const;
export type PayrollErrorCode = (typeof PayrollErrorCode)[keyof typeof PayrollErrorCode];
