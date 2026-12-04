import { ConflictException } from '@nestjs/common';
import { Prisma } from '@api/generated/prisma/client';

const UNIQUE_VIOLATION = 'P2002';

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION;
}

/** Turns a unique violation into 409 CONFLICT (docs/conventions/API_DESIGN.md). */
export function rethrowConflict(message: string): (error: unknown) => never {
  return (error: unknown) => {
    throw isUniqueViolation(error) ? new ConflictException(message) : error;
  };
}
