import type { components } from '@app/core/api/schema';

type Schemas = components['schemas'];

export type CompanyDetails = Schemas['CompanyDetailsDto'];
export type SaveCompanyDetails = Schemas['SaveCompanyDetailsDto'];

/** The same rules as SaveCompanyDetailsDto in the API. */
export const COMPANY_FIELDS = [
  { name: 'name', maxLength: 200 },
  { name: 'taxCode', maxLength: 14 },
  { name: 'address', maxLength: 300 },
  { name: 'legalRepresentative', maxLength: 200 },
  { name: 'legalRepresentativeTitle', maxLength: 200 },
] as const satisfies readonly { name: keyof SaveCompanyDetails; maxLength: number }[];
export const TAX_CODE_PATTERN = /^\s*\d{10}(-\d{3})?\s*$/;
