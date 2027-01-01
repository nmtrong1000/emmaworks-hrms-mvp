import type { components } from './schema';

type Schemas = components['schemas'];

/** One key per value of the API's enum, so a missing or a wrong one does not compile. */
type EnumOf<Name extends keyof Schemas> = {
  readonly [Value in Extract<Schemas[Name], string>]: Value;
};

/** The same for attendance, overtime, leave and profile requests. */
export const REQUEST_STATUSES = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const satisfies EnumOf<'CorrectionRequestStatus'>;

export const EMPLOYEE_STATUSES = {
  ACTIVE: 'ACTIVE',
  RESIGNED: 'RESIGNED',
} as const satisfies EnumOf<'EmployeeStatus'>;

export const ACCOUNT_STATUSES = {
  ACTIVE: 'ACTIVE',
  DEACTIVATED: 'DEACTIVATED',
  CLOSED: 'CLOSED',
} as const satisfies EnumOf<'AccountStatus'>;

/** An account status, or none for an employee without an account. */
export const ACCOUNT_FILTERS = {
  ...ACCOUNT_STATUSES,
  NONE: 'NONE',
} as const satisfies EnumOf<'AccountFilter'>;

export const ACCOUNT_LANGUAGES = {
  VI: 'VI',
  EN: 'EN',
} as const satisfies EnumOf<'Language'>;

export const CONTRACT_TYPES = {
  PROBATION: 'PROBATION',
  DEFINITE_TERM: 'DEFINITE_TERM',
  INDEFINITE_TERM: 'INDEFINITE_TERM',
} as const satisfies EnumOf<'ContractType'>;

export const CONTRACT_STATUSES = {
  UPCOMING: 'UPCOMING',
  IN_EFFECT: 'IN_EFFECT',
  ENDED: 'ENDED',
} as const satisfies EnumOf<'ContractStatus'>;

export const CONTRACT_EXCEPTIONS = {
  OLDER_WORKER: 'OLDER_WORKER',
  FOREIGN_WORKER: 'FOREIGN_WORKER',
  UNION_OFFICER: 'UNION_OFFICER',
} as const satisfies EnumOf<'ContractException'>;

export const PROBATION_JOB_GROUPS = {
  ENTERPRISE_MANAGER: 'ENTERPRISE_MANAGER',
  COLLEGE_LEVEL: 'COLLEGE_LEVEL',
  INTERMEDIATE_LEVEL: 'INTERMEDIATE_LEVEL',
  OTHER: 'OTHER',
} as const satisfies EnumOf<'ProbationJobGroup'>;

export const CONTRACT_CHANGE_ACTIONS = {
  ADD_CONTRACT: 'ADD_CONTRACT',
  UPDATE_CONTRACT: 'UPDATE_CONTRACT',
  DELETE_CONTRACT: 'DELETE_CONTRACT',
  ADD_APPENDIX: 'ADD_APPENDIX',
  UPDATE_APPENDIX: 'UPDATE_APPENDIX',
  DELETE_APPENDIX: 'DELETE_APPENDIX',
  ADD_SIGNED_COPY: 'ADD_SIGNED_COPY',
  DELETE_SIGNED_COPY: 'DELETE_SIGNED_COPY',
} as const satisfies EnumOf<'ContractChangeAction'>;

export const GENDERS = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
} as const satisfies EnumOf<'Gender'>;

export const DOCUMENT_TYPES = {
  ID_CARD_COPY: 'ID_CARD_COPY',
  DEGREE_OR_CERTIFICATE: 'DEGREE_OR_CERTIFICATE',
  OTHER: 'OTHER',
} as const satisfies EnumOf<'DocumentType'>;

export const ATTENDANCE_STATUSES = {
  PRESENT: 'PRESENT',
  WORKING: 'WORKING',
  INCOMPLETE: 'INCOMPLETE',
  NOT_CHECKED_IN: 'NOT_CHECKED_IN',
  ABSENT: 'ABSENT',
  OFF: 'OFF',
} as const satisfies EnumOf<'AttendanceStatus'>;

export const CALENDAR_DAY_TYPES = {
  WORKING_DAY: 'WORKING_DAY',
  REST_DAY: 'REST_DAY',
  DAY_OFF: 'DAY_OFF',
} as const satisfies EnumOf<'CalendarDayType'>;

export const CALENDAR_ENTRY_TYPES = {
  DAY_OFF: 'DAY_OFF',
  WORKING_DAY: 'WORKING_DAY',
} as const satisfies EnumOf<'WorkingCalendarEntryType'>;

export const DAY_HALVES = {
  MORNING: 'MORNING',
  AFTERNOON: 'AFTERNOON',
} as const satisfies EnumOf<'DayHalf'>;

export const ENTITLEMENT_STATUSES = {
  CALCULATED: 'CALCULATED',
  NOT_CALCULATED: 'NOT_CALCULATED',
} as const satisfies EnumOf<'EntitlementStatus'>;

export const HEALTH_STATUSES = {
  UP: 'UP',
  DOWN: 'DOWN',
} as const satisfies EnumOf<'HealthStatus'>;

export const AUDIT_ACTIONS = {
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
} as const satisfies EnumOf<'AuditAction'>;

export const AUDIT_ENTITY_TYPES = {
  DEPARTMENT: 'DEPARTMENT',
  POSITION: 'POSITION',
  EMPLOYEE: 'EMPLOYEE',
  USER_ACCOUNT: 'USER_ACCOUNT',
  EMPLOYEE_DOCUMENT: 'EMPLOYEE_DOCUMENT',
  PROFILE_CHANGE_REQUEST: 'PROFILE_CHANGE_REQUEST',
  SHIFT: 'SHIFT',
  SHIFT_ASSIGNMENT: 'SHIFT_ASSIGNMENT',
  WORKING_CALENDAR_ENTRY: 'WORKING_CALENDAR_ENTRY',
  ATTENDANCE_RECORD: 'ATTENDANCE_RECORD',
  CORRECTION_REQUEST: 'CORRECTION_REQUEST',
  OVERTIME_REQUEST: 'OVERTIME_REQUEST',
  LEAVE_TYPE: 'LEAVE_TYPE',
  LEAVE_ENTITLEMENT: 'LEAVE_ENTITLEMENT',
  LEAVE_REQUEST: 'LEAVE_REQUEST',
  ALLOWANCE_TYPE: 'ALLOWANCE_TYPE',
  CONTRACT: 'CONTRACT',
  CONTRACT_APPENDIX: 'CONTRACT_APPENDIX',
  COMPANY_DETAILS: 'COMPANY_DETAILS',
  CONTRACT_TEMPLATE: 'CONTRACT_TEMPLATE',
  PAY_PERIOD_CUT_OFF: 'PAY_PERIOD_CUT_OFF',
  PAYROLL_RATE_SET: 'PAYROLL_RATE_SET',
  EMPLOYEE_TAX_INSURANCE: 'EMPLOYEE_TAX_INSURANCE',
} as const satisfies EnumOf<'AuditEntityType'>;
