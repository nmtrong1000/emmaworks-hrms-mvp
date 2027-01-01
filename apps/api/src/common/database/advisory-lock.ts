import type { PrismaService } from './prisma.service';

/** The first number of each lock key; no two areas share one. */
export const LockArea = {
  WORKING_CALENDAR: 5_010_001,
  LEAVE: 5_010_002,
  OVERTIME: 5_010_003,
  MANAGERS: 5_010_004,
  CONTRACTS: 5_010_005,
  PAYROLL_SETTINGS: 5_010_006,
} as const;

export type LockArea = (typeof LockArea)[keyof typeof LockArea];

/**
 * Waits for, then holds until the transaction ends, the lock of the area, or of one id in it.
 * Take it in a transaction, before the check that the write depends on.
 */
export async function takeLock(prisma: PrismaService, area: LockArea, id?: string): Promise<void> {
  if (id === undefined) {
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(${area}::int)`;
  } else {
    await prisma.$executeRaw`SELECT pg_advisory_xact_lock(${area}::int, hashtext(${id}))`;
  }
}
