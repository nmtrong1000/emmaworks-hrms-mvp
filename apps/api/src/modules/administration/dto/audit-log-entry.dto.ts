import { ApiProperty } from '@nestjs/swagger';
import { FilterDay, FilterIds, FilterValues, buildSortedQuery } from '@api/common/http/list-query';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';

const SORT_FIELDS = ['createdAt', 'action', 'entityType'] as const;
export type AuditLogSortField = (typeof SORT_FIELDS)[number];

export class AuditChangeDto {
  @ApiProperty({ example: 'positionId' })
  readonly field!: string;

  @ApiProperty({
    nullable: true,
    oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    description:
      'Null when there was no value, or for a change to an employee profile, document, profile change request or shift assignment.',
  })
  readonly old!: string | number | boolean | null;

  @ApiProperty({
    nullable: true,
    oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    description:
      'Null when there is no value, or for a change to an employee profile, document, profile change request or shift assignment.',
  })
  readonly new!: string | number | boolean | null;
}

export class AuditLogEntryDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt!: string;

  @ApiProperty({
    format: 'uuid',
    nullable: true,
    type: String,
    description: 'Null for a scheduled job.',
  })
  readonly actorAccountId!: string | null;

  @ApiProperty({
    format: 'email',
    nullable: true,
    type: String,
    description: 'Null for a scheduled job or a deleted account.',
  })
  readonly actorEmail!: string | null;

  @ApiProperty({ enum: AuditAction, enumName: 'AuditAction' })
  readonly action!: AuditAction;

  @ApiProperty({ enum: AuditEntityType, enumName: 'AuditEntityType' })
  readonly entityType!: AuditEntityType;

  @ApiProperty({ format: 'uuid' })
  readonly entityId!: string;

  @ApiProperty({ format: 'uuid', nullable: true, type: String })
  readonly employeeId!: string | null;

  @ApiProperty({ type: [AuditChangeDto] })
  readonly changes!: AuditChangeDto[];
}

export class ListAuditLogQueryDto extends buildSortedQuery(SORT_FIELDS) {
  @FilterIds()
  readonly actorAccountId?: string[];

  @FilterIds()
  readonly employeeId?: string[];

  @FilterValues(AuditAction, 'AuditAction')
  readonly action?: AuditAction[];

  @FilterValues(AuditEntityType, 'AuditEntityType')
  readonly entityType?: AuditEntityType[];

  @FilterDay()
  readonly from?: string;

  @FilterDay()
  readonly to?: string;
}
