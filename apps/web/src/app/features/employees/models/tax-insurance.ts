import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type TaxInsurance = Schemas['EmployeeTaxInsuranceDto'];
export type SaveTaxInsurance = Schemas['SaveTaxInsuranceDto'];
export type ProposedTaxInsuranceChange = Schemas['ProposedTaxInsuranceDto'];

export const MAX_DEPENDANTS = 20;

/** What applies in a period: the latest entry up to it, or no dependants and the contract. */
export function findEntry(
  entries: TaxInsurance['entries'],
  month: string,
): Omit<SaveTaxInsurance, 'fromMonth'> {
  const latest = entries
    .filter(({ fromMonth }) => fromMonth <= month)
    .sort((a, b) => b.fromMonth.localeCompare(a.fromMonth))
    .at(0);
  return {
    dependants: latest?.dependants ?? 0,
    insuranceSalary: latest?.insuranceSalary ?? null,
  };
}
