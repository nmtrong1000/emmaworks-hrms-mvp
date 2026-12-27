import type { FieldCatalog, FieldValues } from '@api/common/document-template/fields';
import { ContractTemplateKind } from '@api/generated/prisma/enums';

// The fields the system has data for. The parts of a date are for a form with three blanks:
// "ngày …… tháng …… năm ……".
const SHARED_FIELDS = {
  'company.name': { type: 'text' },
  'company.tax_code': { type: 'text' },
  'company.address': { type: 'text' },
  'company.legal_representative': { type: 'text' },
  'company.legal_representative_title': { type: 'text' },
  'employee.code': { type: 'text' },
  'employee.full_name': { type: 'text' },
  'employee.birth_date': { type: 'date' },
  'employee.birth_date_day': { type: 'date_day', source: 'employee.birth_date' },
  'employee.birth_date_month': { type: 'date_month', source: 'employee.birth_date' },
  'employee.birth_date_year': { type: 'date_year', source: 'employee.birth_date' },
  'employee.gender': { type: 'gender' },
  'employee.salutation': { type: 'salutation', source: 'employee.gender' },
  'employee.phone': { type: 'text' },
  'employee.address': { type: 'text' },
  'employee.id_number': { type: 'text' },
  'employee.id_issue_date': { type: 'date' },
  'employee.id_issue_date_day': { type: 'date_day', source: 'employee.id_issue_date' },
  'employee.id_issue_date_month': { type: 'date_month', source: 'employee.id_issue_date' },
  'employee.id_issue_date_year': { type: 'date_year', source: 'employee.id_issue_date' },
  'employee.id_issue_place': { type: 'text' },
  'employee.bank_name': { type: 'text' },
  'employee.bank_account_number': { type: 'text' },
  'employee.bank_account_holder': { type: 'text' },
  'contract.department': { type: 'text' },
  'contract.number': { type: 'text' },
  'contract.start_date': { type: 'date' },
  'contract.start_date_day': { type: 'date_day', source: 'contract.start_date' },
  'contract.start_date_month': { type: 'date_month', source: 'contract.start_date' },
  'contract.start_date_year': { type: 'date_year', source: 'contract.start_date' },
  'contract.end_date': { type: 'date' },
  'contract.end_date_day': { type: 'date_day', source: 'contract.end_date' },
  'contract.end_date_month': { type: 'date_month', source: 'contract.end_date' },
  'contract.end_date_year': { type: 'date_year', source: 'contract.end_date' },
} as const satisfies FieldCatalog;

const CONTRACT_FIELDS = {
  ...SHARED_FIELDS,
  'contract.job_title': { type: 'text' },
  'contract.base_salary': { type: 'money' },
  'contract.base_salary_words': { type: 'money_words', source: 'contract.base_salary' },
  'contract.allowances': { type: 'text' },
} as const satisfies FieldCatalog;

const APPENDIX_FIELDS = {
  ...SHARED_FIELDS,
  'appendix.date': { type: 'date' },
  'appendix.date_day': { type: 'date_day', source: 'appendix.date' },
  'appendix.date_month': { type: 'date_month', source: 'appendix.date' },
  'appendix.date_year': { type: 'date_year', source: 'appendix.date' },
  'appendix.changed_terms': { type: 'text' },
} as const satisfies FieldCatalog;

/** An undefined value is missing from the profile, the company details or the contract. */
export type SharedValues = FieldValues<typeof SHARED_FIELDS>;
export type ContractValues = FieldValues<typeof CONTRACT_FIELDS>;
export type AppendixValues = FieldValues<typeof APPENDIX_FIELDS>;

/** The fields a template of this kind may have. */
export function getFields(
  kind: ContractTemplateKind,
): typeof CONTRACT_FIELDS | typeof APPENDIX_FIELDS {
  return kind === ContractTemplateKind.APPENDIX ? APPENDIX_FIELDS : CONTRACT_FIELDS;
}
