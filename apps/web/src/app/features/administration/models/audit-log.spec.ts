import { getAuditValueKey } from './audit-log';

describe('Audit log values', () => {
  describe('given a change of a field', () => {
    it.each([
      ['CONTRACT', 'contractType', 'PROBATION', 'enums.ContractType.PROBATION'],
      ['EMPLOYEE', 'status', 'ACTIVE', 'enums.EmployeeStatus.ACTIVE'],
      ['USER_ACCOUNT', 'status', 'ACTIVE', 'enums.AccountStatus.ACTIVE'],
      ['ALLOWANCE_TYPE', 'active', true, 'administration.auditLog.yes'],
      ['ALLOWANCE_TYPE', 'active', false, 'administration.auditLog.no'],
      ['CONTRACT', 'jobTitle', 'PROBATION', null],
      ['LEAVE_ENTITLEMENT', 'year', 2027, null],
    ] as const)('when %s has %s %s, then its text is %s', (entityType, field, value, key) => {
      expect(getAuditValueKey(entityType, field, value)).toBe(key);
    });
  });
});
