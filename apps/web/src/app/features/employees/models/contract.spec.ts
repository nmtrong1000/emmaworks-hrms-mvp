import { FormControl } from '@angular/forms';
import {
  type Contract,
  type ContractAppendix,
  findPaperInEffect,
  listPaperActions,
  readAmount,
  selectSignedCopy,
  suggestStartDate,
  validateAmount,
} from './contract';

const TERMS = { jobTitle: 'Kế toán', salary: '12000000', allowances: [] };
const SIGNED_COPY = { fileName: 'a.pdf', sizeBytes: 1, uploadedAt: '2027-01-05T02:00:00.000Z' };

function createAppendix(fields: Partial<ContractAppendix> = {}): ContractAppendix {
  return {
    id: 'a1',
    effectiveFrom: '2027-07-01',
    otherTerms: null,
    signedCopy: null,
    ...TERMS,
    ...fields,
  };
}

function createContract(fields: Partial<Contract> = {}): Contract {
  return {
    id: 'c1',
    employeeId: 'e1',
    employeeCode: 'NV001',
    employeeName: 'An',
    number: '001/2027/HĐLĐ',
    type: 'DEFINITE_TERM',
    startDate: '2027-01-04',
    endDate: '2028-01-03',
    effectiveEndDate: '2028-01-03',
    probationJobGroup: null,
    legalException: null,
    status: 'IN_EFFECT',
    currentTerms: TERMS,
    signedCopy: null,
    appendices: [],
    canEdit: true,
    isOwn: false,
    ...TERMS,
    ...fields,
  };
}

describe('AC-14.06 a signed paper is locked', () => {
  describe('given a contract and its appendix', () => {
    it.each([
      ['an unsigned contract', createContract(), null, ['ADD_SIGNED_COPY', 'DELETE_CONTRACT']],
      [
        'an unsigned contract with an appendix',
        createContract({ appendices: [createAppendix()] }),
        null,
        ['ADD_SIGNED_COPY'],
      ],
      [
        'a signed contract',
        createContract({ signedCopy: SIGNED_COPY }),
        null,
        ['DELETE_SIGNED_COPY', 'ADD_APPENDIX'],
      ],
      [
        'a signed contract with an unsigned appendix',
        createContract({ signedCopy: SIGNED_COPY, appendices: [createAppendix()] }),
        null,
        ['DELETE_SIGNED_COPY'],
      ],
      [
        'a signed contract with a signed appendix',
        createContract({
          signedCopy: SIGNED_COPY,
          appendices: [createAppendix({ signedCopy: SIGNED_COPY })],
        }),
        null,
        ['DELETE_SIGNED_COPY', 'ADD_APPENDIX'],
      ],
      [
        'an unsigned appendix',
        createContract({ signedCopy: SIGNED_COPY }),
        createAppendix(),
        ['ADD_SIGNED_COPY', 'UPDATE_APPENDIX', 'DELETE_APPENDIX'],
      ],
      [
        'a signed appendix',
        createContract(),
        createAppendix({ signedCopy: SIGNED_COPY }),
        ['DELETE_SIGNED_COPY'],
      ],
    ])('when it is %s, then the right actions are offered', (_what, contract, appendix, kinds) => {
      expect(listPaperActions(contract, appendix).map(({ kind }) => kind)).toEqual(kinds);
    });
  });

  describe('given HR picks a file as the signed copy', () => {
    it.each([
      ['HD.PDF', 100, 'chosen'],
      ['hd.docx', 100, 'refused'],
      ['pdf', 100, 'refused'],
      ['hd.png', 10 * 1024 * 1024, 'chosen'],
      ['hd.png', 10 * 1024 * 1024 + 1, 'refused'],
    ])('when it is %s of %i bytes, then it is %s', (name, size, kind) => {
      const file = new File([new Uint8Array(size)], name);

      expect(selectSignedCopy(file).kind).toBe(kind);
    });
  });
});

describe('AC-14.07 the paper in effect', () => {
  describe('given a contract with appendices from 2027-07-01 and 2027-09-01', () => {
    const appendices = [
      createAppendix({ id: 'a2', effectiveFrom: '2027-09-01' }),
      createAppendix({ id: 'a1' }),
    ];

    it.each([
      ['2027-06-30', 'c1'],
      ['2027-07-01', 'a1'],
      ['2027-10-01', 'a2'],
    ])('when it is %s, then it is %s', (today, id) => {
      expect(findPaperInEffect(createContract({ appendices }), today)).toBe(id);
    });

    it('when the contract has ended, then there is none', () => {
      expect(findPaperInEffect(createContract({ status: 'ENDED' }), '2029-01-01')).toBeNull();
    });
  });
});

describe('AC-14.01 HR types an amount', () => {
  describe('given the amount field', () => {
    it('when HR writes separators, then they are left out', () => {
      expect(readAmount('12.000 000')).toBe('12000000');
    });

    it.each([
      ['12,000,000', true],
      ['0', false],
      ['-5', false],
      ['12tr', false],
      ['1000000000000', false],
    ])('when HR types %s, then valid is %s', (text, isValid) => {
      expect(new FormControl(text, validateAmount).valid).toBe(isValid);
    });
  });
});

describe('AC-14.16 the start date proposed for a new contract', () => {
  describe('given an employee who joined on 2027-01-04', () => {
    const employee = { startDate: '2027-01-04', needsFirstContract: false };

    it.each([
      ['without a contract', [], '2027-01-04'],
      ['with a contract that ends', ['2027-02-28'], '2027-03-01'],
      ['with a contract without an end', [null], null],
      ['with an older contract too', ['2027-12-31', '2027-02-28'], '2028-01-01'],
    ])('when HR opens the form %s, then it is right', (_what, ends, expected) => {
      const contracts = ends.map((effectiveEndDate) => ({ effectiveEndDate }));

      expect(suggestStartDate(employee, contracts)).toBe(expected);
    });

    it('when they are of before the system, then none is proposed', () => {
      expect(suggestStartDate({ ...employee, needsFirstContract: true }, [])).toBeNull();
    });
  });
});
