import { Injectable } from '@nestjs/common';
import type { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { PrismaService } from '@api/common/database/prisma.service';

export type AuditValue = string | number | boolean | null;

export interface AuditChange {
  readonly field: string;
  readonly old: AuditValue;
  readonly new: AuditValue;
}

export interface AuditEntryInput {
  readonly actorAccountId: string | null;
  readonly action: AuditAction;
  readonly entityType: AuditEntityType;
  readonly entityId: string;
  readonly employeeId?: string | null;
  readonly changes: readonly AuditChange[];
}

export type DatabaseClient = Prisma.TransactionClient;

export function listChanges<T extends Readonly<Record<string, AuditValue>>>(
  before: T | null,
  after: T | null,
): AuditChange[] {
  const fields = Object.keys(after ?? before ?? {});
  return fields.flatMap((field) => {
    const old = before?.[field] ?? null;
    const value = after?.[field] ?? null;
    return old === value ? [] : [{ field, old, new: value }];
  });
}

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Writes one entry with the client of the change, so both commit or neither does. */
  async record(client: DatabaseClient, entry: AuditEntryInput): Promise<void> {
    await client.auditLogEntry.create({
      data: {
        actorAccountId: entry.actorAccountId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        employeeId: entry.employeeId ?? null,
        changes: entry.changes.map((change) => ({ ...change })),
      },
    });
  }

  async recordMany(client: DatabaseClient, entries: readonly AuditEntryInput[]): Promise<void> {
    if (entries.length === 0) {
      return;
    }
    await client.auditLogEntry.createMany({
      data: entries.map((entry) => ({
        actorAccountId: entry.actorAccountId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        employeeId: entry.employeeId ?? null,
        changes: entry.changes.map((change) => ({ ...change })),
      })),
    });
  }

  async deleteOlderThan(before: Date): Promise<number> {
    const result = await this.prisma.auditLogEntry.deleteMany({
      where: { createdAt: { lt: before } },
    });
    return result.count;
  }
}
