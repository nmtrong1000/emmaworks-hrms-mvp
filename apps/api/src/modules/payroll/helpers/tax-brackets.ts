import type { Prisma } from '@api/generated/prisma/client';
import type { TaxBracketDto } from '@api/modules/payroll/dto/rate-set.dto';

export function areBracketsInOrder(brackets: readonly TaxBracketDto[]): boolean {
  return brackets.every(({ upTo }, index) => {
    if (index === brackets.length - 1) {
      return upTo === null;
    }
    const before = index === 0 ? '0' : brackets[index - 1].upTo;
    return upTo !== null && before !== null && Number(upTo) > Number(before);
  });
}

function isTaxBracket(value: Prisma.JsonValue): value is { upTo: string | null; rate: string } {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof value['rate'] === 'string' &&
    (value['upTo'] === null || typeof value['upTo'] === 'string')
  );
}

export function readTaxBrackets(stored: Prisma.JsonValue): TaxBracketDto[] {
  if (!Array.isArray(stored) || !stored.every(isTaxBracket)) {
    throw new Error('Stored tax brackets are malformed');
  }
  return stored.map(({ upTo, rate }) => ({ upTo, rate }));
}

export function formatTaxBrackets(brackets: readonly TaxBracketDto[]): string {
  return brackets.map(({ upTo, rate }) => `${upTo ?? '∞'}: ${rate}%`).join('; ');
}
