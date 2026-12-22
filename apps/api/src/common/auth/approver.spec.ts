import { type Approver, canApprove, canEdit, canResign } from './approver';
import { ROLES, type Role } from './role';

const LEADERS = new Map<string, Role>([
  ['lan', ROLES.HR],
  ['mai', ROLES.HR],
  ['hung', ROLES.MANAGER],
  ['hoa', ROLES.MANAGER],
]);

function toApprover(employeeId: string, role: Role | null): Approver {
  return { accountId: `account-${employeeId}`, employeeId, role, leaders: LEADERS };
}

describe('the rules for the requests and data of others', () => {
  describe('given Lan and Mai are HR users, Hùng and Hoa are Managers and An is an Employee', () => {
    it.each<[string, Role | null, string, boolean, boolean, boolean]>([
      ['lan', ROLES.HR, 'an', true, true, true],
      ['lan', ROLES.HR, 'mai', false, false, false],
      ['lan', ROLES.HR, 'hung', false, false, false],
      ['lan', ROLES.HR, 'lan', false, false, false],
      ['hung', ROLES.MANAGER, 'an', true, true, true],
      ['hung', ROLES.MANAGER, 'mai', true, true, true],
      ['hung', ROLES.MANAGER, 'hoa', true, false, true],
      ['hung', ROLES.MANAGER, 'hung', true, false, false],
      ['an', ROLES.EMPLOYEE, 'mai', false, false, false],
      ['nobody', null, 'an', false, false, false],
    ])(
      'when %s (%s) acts on %s, then approve is %s, edit is %s and resign is %s',
      (name, role, employeeId, approve, edit, resign) => {
        const approver = toApprover(name, role);

        const rules = [canApprove, canEdit, canResign].map((rule) => rule(approver, employeeId));

        expect(rules).toEqual([approve, edit, resign]);
      },
    );
  });
});
