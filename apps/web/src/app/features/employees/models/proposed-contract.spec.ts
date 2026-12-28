import type { ProfileContractChange } from './contract';
import { listProposedRows } from './proposed-contract';

const CONTRACT = {
  number: '001/2027/HĐLĐ',
  type: 'DEFINITE_TERM' as const,
  startDate: '2027-01-04',
  endDate: '2028-01-03',
  probationJobGroup: null,
  legalException: null,
  jobTitle: 'Kế toán',
  salary: '12000000',
  allowances: [],
};
const LUNCH = { allowanceTypeId: 'a', allowanceTypeName: 'Ăn trưa', amount: '730000' };

function createChange(fields: Partial<ProfileContractChange>): ProfileContractChange {
  return {
    action: 'UPDATE_CONTRACT',
    contractId: 'c1',
    appendixId: null,
    contractNumber: CONTRACT.number,
    currentContract: null,
    proposedContract: null,
    currentAppendix: null,
    proposedAppendix: null,
    signedCopy: null,
    ...fields,
  };
}

const listFields = (change: ProfileContractChange) =>
  listProposedRows(change, 'vi').map(({ field }) => field);

describe('AC-14.13 the approver sees each proposed value', () => {
  describe('given a contract', () => {
    it('when a request adds an allowance, then only the allowances are listed', () => {
      const change = createChange({
        currentContract: CONTRACT,
        proposedContract: { ...CONTRACT, allowances: [LUNCH] },
      });

      expect(listFields(change)).toEqual(['allowances']);
    });

    it('when a request makes it indefinite, then the end date goes', () => {
      const change = createChange({
        currentContract: CONTRACT,
        proposedContract: { ...CONTRACT, type: 'INDEFINITE_TERM', endDate: null },
      });

      expect(listProposedRows(change, 'vi')).toEqual([
        {
          field: 'type',
          current: { key: 'enums.ContractType.DEFINITE_TERM' },
          proposed: { key: 'enums.ContractType.INDEFINITE_TERM' },
        },
        { field: 'endDate', current: { text: '2028-01-03' }, proposed: null },
      ]);
    });

    it('when a request adds a new one, then every value it has is listed', () => {
      const change = createChange({ action: 'ADD_CONTRACT', proposedContract: CONTRACT });

      expect(listFields(change)).toEqual([
        'number',
        'type',
        'startDate',
        'endDate',
        'jobTitle',
        'salary',
      ]);
    });

    it('when a request adds an appendix, then its date is listed', () => {
      const { jobTitle, salary, allowances } = CONTRACT;
      const change = createChange({
        action: 'ADD_APPENDIX',
        proposedAppendix: {
          effectiveFrom: '2027-07-01',
          otherTerms: null,
          ...{ jobTitle, salary, allowances },
        },
      });

      expect(listFields(change)).toEqual(['effectiveFrom', 'jobTitle', 'salary']);
    });
  });
});
