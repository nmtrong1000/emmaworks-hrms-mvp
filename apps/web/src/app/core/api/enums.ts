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

export const GENDERS = {
  MALE: 'MALE',
  FEMALE: 'FEMALE',
} as const satisfies EnumOf<'Gender'>;

export const DOCUMENT_TYPES = {
  LABOUR_CONTRACT: 'LABOUR_CONTRACT',
  CONTRACT_APPENDIX: 'CONTRACT_APPENDIX',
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
} as const satisfies EnumOf<'AuditEntityType'>;
