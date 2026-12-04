import { Injectable } from '@nestjs/common';
import type { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { PrismaService } from '@api/common/database/prisma.service';

/** A value as the audit log keeps it: JSON, with dates as `YYYY-MM-DD` or ISO strings. */
export type AuditValue = string | number | boolean | null;

export interface AuditChange {
  readonly field: string;
  readonly old: AuditValue;
  readonly new: AuditValue;
}

export interface AuditEntryInput {
  /** User account that made the change; null for a scheduled job. */
  readonly actorAccountId: string | null;
  readonly action: AuditAction;
  readonly entityType: AuditEntityType;
  readonly entityId: string;
  readonly employeeId?: string | null;
  readonly changes: readonly AuditChange[];
}

/** The client to write with: the Prisma client, or the transaction the change runs in. */
export type DatabaseClient = Prisma.TransactionClient;

/** The fields whose values differ between two snapshots of a record. */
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

/** HLD C3 "Audit Log": who changed what and when (BRD 4.4, NFR-18). */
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

  /** Writes several entries in one query, with the client of the change. */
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

  /** Deletes entries created before `before` (NFR-19). Returns how many were deleted. */
  async deleteOlderThan(before: Date): Promise<number> {
    const result = await this.prisma.auditLogEntry.deleteMany({
      where: { createdAt: { lt: before } },
    });
    return result.count;
  }
}
