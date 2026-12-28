import { type PaperData, type PaperTerms, buildAppendixValues } from './contract-values';

const PAPER: PaperData = {
  company: null,
  employee: {
    code: 'NV002',
    fullName: 'Nguyễn Văn An',
    dateOfBirth: null,
    gender: null,
    phone: null,
    address: null,
    nationalIdNumber: null,
    nationalIdIssueDate: null,
    nationalIdIssuePlace: null,
    bankName: null,
    bankAccountNumber: null,
    bankAccountHolder: null,
    departmentName: 'Kinh doanh',
  },
  number: '001/2027/HĐLĐ',
  startDate: '2027-01-04',
  endDate: null,
};

const BEFORE: PaperTerms = {
  jobTitle: 'Nhân viên kinh doanh',
  salary: '12000000',
  allowances: [{ allowanceTypeName: 'Ăn trưa', amount: '730000' }],
};

describe('AC-15.05 the terms an appendix changes', () => {
  describe('given An has 12,000,000 and “Ăn trưa” 730,000', () => {
    it.each<[string, Partial<PaperTerms>, string | null, string]>([
      ['takes the allowance away', { allowances: [] }, null, 'Phụ cấp: Không có'],
      [
        'raises the allowance',
        { allowances: [{ allowanceTypeName: 'Ăn trưa', amount: '800000' }] },
        null,
        'Phụ cấp: Ăn trưa 800.000 đồng/tháng',
      ],
      [
        'raises the salary and adds other terms',
        { salary: '15500000' },
        'Làm việc từ xa.',
        'Mức lương: 15.500.000 đồng/tháng (Mười lăm triệu năm trăm nghìn đồng)\nLàm việc từ xa.',
      ],
      ['has only other terms', {}, 'Làm việc từ xa.', 'Làm việc từ xa.'],
    ])('when the appendix %s, then only that is listed', (_what, changes, otherTerms, text) => {
      const values = buildAppendixValues(PAPER, {
        effectiveFrom: '2027-07-01',
        before: BEFORE,
        after: { ...BEFORE, ...changes },
        otherTerms,
      });

      expect(values['appendix.changed_terms']).toBe(text);
    });
  });
});
