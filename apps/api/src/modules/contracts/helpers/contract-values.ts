import type { ContractTerms } from '@api/common/contracts/contract-terms';
import { formatMoney, formatMoneyWords } from '@api/common/document-template/fill/format';
import { ContractTemplateKind, Gender } from '@api/generated/prisma/enums';
import type { AppendixValues, ContractValues, SharedValues } from './contract-fields';

const NO_ALLOWANCES = 'Không có';

const GENDERS: Readonly<Record<Gender, string>> = { MALE: 'male', FEMALE: 'female' };

export interface PaperCompany {
  readonly name: string;
  readonly taxCode: string;
  readonly address: string;
  readonly legalRepresentative: string;
  readonly legalRepresentativeTitle: string;
}

/** Days are `YYYY-MM-DD`; a null is missing from the profile. */
export interface PaperEmployee {
  readonly code: string;
  readonly fullName: string;
  readonly dateOfBirth: string | null;
  readonly gender: Gender | null;
  readonly phone: string | null;
  readonly address: string | null;
  readonly nationalIdNumber: string | null;
  readonly nationalIdIssueDate: string | null;
  readonly nationalIdIssuePlace: string | null;
  readonly bankName: string | null;
  readonly bankAccountNumber: string | null;
  readonly bankAccountHolder: string | null;
  readonly departmentName: string;
}

export interface PaperData {
  readonly company: PaperCompany | null;
  readonly employee: PaperEmployee;
  readonly number: string;
  readonly startDate: string;
  readonly endDate: string | null;
}

export type PaperTerms = Pick<ContractTerms, 'jobTitle' | 'salary'> & {
  readonly allowances: readonly Pick<
    ContractTerms['allowances'][number],
    'allowanceTypeName' | 'amount'
  >[];
};

export interface AppendixData {
  readonly effectiveFrom: string;
  readonly before: PaperTerms;
  readonly after: PaperTerms;
  readonly otherTerms: string | null;
}

function listAllowances({ allowances }: PaperTerms, separator: string): string[] {
  return allowances.map(
    ({ allowanceTypeName, amount }) =>
      `${allowanceTypeName}${separator}${formatMoney(Number(amount))} đồng/tháng`,
  );
}

function toSharedValues({
  company,
  employee,
  number,
  startDate,
  endDate,
}: PaperData): SharedValues {
  return {
    'company.name': company?.name,
    'company.tax_code': company?.taxCode,
    'company.address': company?.address,
    'company.legal_representative': company?.legalRepresentative,
    'company.legal_representative_title': company?.legalRepresentativeTitle,
    'employee.code': employee.code,
    'employee.full_name': employee.fullName,
    'employee.birth_date': employee.dateOfBirth ?? undefined,
    'employee.gender': employee.gender === null ? undefined : GENDERS[employee.gender],
    'employee.phone': employee.phone ?? undefined,
    'employee.address': employee.address ?? undefined,
    'employee.id_number': employee.nationalIdNumber ?? undefined,
    'employee.id_issue_date': employee.nationalIdIssueDate ?? undefined,
    'employee.id_issue_place': employee.nationalIdIssuePlace ?? undefined,
    'employee.bank_name': employee.bankName ?? undefined,
    'employee.bank_account_number': employee.bankAccountNumber ?? undefined,
    'employee.bank_account_holder': employee.bankAccountHolder ?? undefined,
    'contract.department': employee.departmentName,
    'contract.number': number,
    'contract.start_date': startDate,
    'contract.end_date': endDate ?? undefined,
  };
}

export function buildContractValues(paper: PaperData, terms: PaperTerms): ContractValues {
  return {
    ...toSharedValues(paper),
    'contract.job_title': terms.jobTitle,
    'contract.base_salary': Number(terms.salary),
    'contract.allowances': listAllowances(terms, ': ').join('\n') || NO_ALLOWANCES,
  };
}

export function buildAppendixValues(paper: PaperData, appendix: AppendixData): AppendixValues {
  const { before, after, otherTerms } = appendix;
  const allowances = listAllowances(after, ' ').join('; ');
  const lines: string[] = [];
  if (after.jobTitle !== before.jobTitle) {
    lines.push(`Chức danh: ${after.jobTitle}`);
  }
  if (after.salary !== before.salary) {
    const words = formatMoneyWords(Number(after.salary));
    lines.push(`Mức lương: ${formatMoney(Number(after.salary))} đồng/tháng (${words})`);
  }
  if (allowances !== listAllowances(before, ' ').join('; ')) {
    lines.push(`Phụ cấp: ${allowances || NO_ALLOWANCES}`);
  }
  if (otherTerms !== null) {
    lines.push(otherTerms);
  }
  return {
    ...toSharedValues(paper),
    'appendix.date': appendix.effectiveFrom,
    'appendix.changed_terms': lines.join('\n'),
  };
}

/** Values for a trial file: the employee and the contract are made up. */
export function buildTrialValues(
  kind: ContractTemplateKind,
  company: PaperCompany | null,
): ContractValues | AppendixValues {
  const paper: PaperData = {
    company,
    employee: {
      code: 'NV001',
      fullName: 'Nguyễn Văn An',
      dateOfBirth: '1995-02-03',
      gender: Gender.MALE,
      phone: '0901234567',
      address: '25 Hàng Bài, Hà Nội',
      nationalIdNumber: '001095000000',
      nationalIdIssueDate: '2024-08-15',
      nationalIdIssuePlace: 'Bộ Công an',
      bankName: 'Vietcombank',
      bankAccountNumber: '0011000000000',
      bankAccountHolder: 'NGUYEN VAN AN',
      departmentName: 'Kinh doanh',
    },
    number: '001/2027/HĐLĐ',
    startDate: '2027-01-04',
    endDate: kind === ContractTemplateKind.INDEFINITE_TERM ? null : '2027-03-04',
  };
  const terms: PaperTerms = {
    jobTitle: 'Nhân viên kinh doanh',
    salary: '12000000',
    allowances: [
      { allowanceTypeName: 'Ăn trưa', amount: '730000' },
      { allowanceTypeName: 'Xăng xe', amount: '500000' },
    ],
  };
  return kind === ContractTemplateKind.APPENDIX
    ? buildAppendixValues(paper, {
        effectiveFrom: '2027-02-01',
        before: terms,
        after: { ...terms, jobTitle: 'Trưởng nhóm kinh doanh', salary: '17000000' },
        otherTerms: 'Làm việc từ xa vào thứ Sáu hằng tuần.',
      })
    : buildContractValues(paper, terms);
}
