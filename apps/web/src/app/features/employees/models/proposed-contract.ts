import { formatMoney } from '@app/core/i18n/money';
import type { Language } from '@app/core/i18n/translation-loader';
import type { ContractTerms, ProfileContractChange } from './contract';

type ProposedContract = NonNullable<ProfileContractChange['proposedContract']>;
type ProposedAppendix = NonNullable<ProfileContractChange['proposedAppendix']>;
type Paper = ProposedContract | ProposedAppendix;

/** A value as text, a translation key, or nothing. */
export type ShownValue = { readonly text: string } | { readonly key: string } | null;

export interface ProposedRow {
  readonly field: string;
  readonly current: ShownValue;
  readonly proposed: ShownValue;
}

function showText(text: string | null): ShownValue {
  return text === null ? null : { text };
}

function listTerms(
  { jobTitle, salary, allowances }: ContractTerms,
  language: Language,
): [string, ShownValue][] {
  return [
    ['jobTitle', showText(jobTitle)],
    ['salary', showText(formatMoney(salary, language))],
    [
      'allowances',
      allowances.length === 0
        ? null
        : {
            text: allowances
              .map(
                ({ allowanceTypeName, amount }) =>
                  `${allowanceTypeName}: ${formatMoney(amount, language)}`,
              )
              .sort((a, b) => a.localeCompare(b, 'vi'))
              .join(', '),
          },
    ],
  ];
}

function listValues(paper: Paper | null, language: Language): ReadonlyMap<string, ShownValue> {
  if (paper === null) {
    return new Map();
  }
  const own: [string, ShownValue][] =
    'number' in paper
      ? [
          ['number', showText(paper.number)],
          ['type', { key: `enums.ContractType.${paper.type}` }],
          ['startDate', showText(paper.startDate)],
          ['endDate', showText(paper.endDate)],
          [
            'probationJobGroup',
            paper.probationJobGroup === null
              ? null
              : { key: `enums.ProbationJobGroup.${paper.probationJobGroup}` },
          ],
          [
            'legalException',
            paper.legalException === null
              ? null
              : { key: `enums.ContractException.${paper.legalException}` },
          ],
        ]
      : [
          ['effectiveFrom', showText(paper.effectiveFrom)],
          ['otherTerms', showText(paper.otherTerms)],
        ];
  return new Map([...own, ...listTerms(paper, language)]);
}

/** The values that a request changes, adds or deletes; what stays the same is left out. */
export function listProposedRows(change: ProfileContractChange, language: Language): ProposedRow[] {
  const current = listValues(change.currentContract ?? change.currentAppendix, language);
  const proposed = listValues(change.proposedContract ?? change.proposedAppendix, language);
  return [...new Set([...current.keys(), ...proposed.keys()])]
    .map((field) => ({
      field,
      current: current.get(field) ?? null,
      proposed: proposed.get(field) ?? null,
    }))
    .filter((row) => JSON.stringify(row.current) !== JSON.stringify(row.proposed));
}
