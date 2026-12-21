import { Prisma } from '@api/generated/prisma/client';

const UNIQUE_VIOLATION = 'P2002';

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

export function isUniqueViolationOn(error: unknown, name: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === UNIQUE_VIOLATION &&
    JSON.stringify(error.meta ?? {}).includes(name)
  );
}

const FOREIGN_KEY_VIOLATION = 'P2003';

export function isForeignKeyViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === FOREIGN_KEY_VIOLATION
  );
}
