import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { DateRangeListQueryDto } from '@api/common/http/paged';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';

export class AuditChangeDto {
  @ApiProperty({ example: 'positionId' })
  readonly field!: string;

  @ApiProperty({
    nullable: true,
    oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    description:
      'Null when there was no value, or for a change to an employee profile, document, profile change request or shift assignment (BRD 4.5).',
  })
  readonly old!: string | number | boolean | null;

  @ApiProperty({
    nullable: true,
    oneOf: [{ type: 'string' }, { type: 'number' }, { type: 'boolean' }],
    description:
      'Null when there is no value, or for a change to an employee profile, document, profile change request or shift assignment (BRD 4.5).',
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

export class ListAuditLogQueryDto extends DateRangeListQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Only changes made by this account.' })
  @IsOptional()
  @IsUUID()
  readonly actorAccountId?: string;
}
