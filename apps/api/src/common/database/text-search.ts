import { Prisma } from '@api/generated/prisma/client';
import type { PrismaService } from './prisma.service';

interface SearchColumns {
  readonly employees: 'full_name' | 'code' | 'work_email';
  readonly departments: 'name';
  readonly positions: 'name';
  readonly shifts: 'name';
  readonly leave_types: 'name';
  readonly allowance_types: 'name';
  readonly contracts: 'number';
  readonly working_calendar_entries: 'name';
  readonly user_accounts: 'email';
  readonly employee_documents: 'file_name';
  readonly correction_requests: 'reason';
  readonly overtime_requests: 'reason';
  readonly leave_requests: 'reason';
}

/** Ids of the rows with the text in one of the columns, whatever the case and the accents. */
export async function findIdsByText<T extends keyof SearchColumns>(
  prisma: PrismaService,
  table: T,
  columns: readonly SearchColumns[T][],
  text: string,
): Promise<string[]> {
  const matches = columns.map(
    (column) =>
      Prisma.sql`strpos(hrms.to_search_text(${Prisma.raw(column)}), hrms.to_search_text(${text}::text)) > 0`,
  );
  const rows = await prisma.$queryRaw<{ id: string }[]>(
    Prisma.sql`SELECT id FROM ${Prisma.raw(`hrms.${table}`)} WHERE ${Prisma.join(matches, ' OR ')}`,
  );
  return rows.map(({ id }) => id);
}
