import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { PrismaService } from '@api/common/database/prisma.service';
import type { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { toAllowanceTypeDto } from './allowance-type.queries';
import type { AllowanceTypeDto } from './dto/allowance-type.dto';

@Injectable()
export class AllowanceTypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async create(name: string, actor: CurrentUser): Promise<AllowanceTypeDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      return await this.prisma.transaction(async () => {
        const created = await this.prisma.allowanceType.create({ data: { name } });
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.ALLOWANCE_TYPE,
          entityId: created.id,
          changes: listChanges(null, { name: created.name, active: created.active }),
        });
        return toAllowanceTypeDto(created);
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An allowance type with this name exists');
      }
      throw error;
    }
  }

  async rename(id: string, name: string, actor: CurrentUser): Promise<AllowanceTypeDto> {
    try {
      return await this.save(id, { name }, actor);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('An allowance type with this name exists');
      }
      throw error;
    }
  }

  setActive(id: string, active: boolean, actor: CurrentUser): Promise<AllowanceTypeDto> {
    return this.save(id, { active }, actor);
  }

  private async save(
    id: string,
    data: Prisma.AllowanceTypeUpdateInput,
    actor: CurrentUser,
  ): Promise<AllowanceTypeDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    return this.prisma.transaction(async () => {
      const before = await this.prisma.allowanceType.findUnique({ where: { id } });
      if (before === null) {
        throw new NotFoundException('No such allowance type');
      }
      const after = await this.prisma.allowanceType.update({ where: { id }, data });
      const changes = listChanges(
        { name: before.name, active: before.active },
        { name: after.name, active: after.active },
      );
      if (changes.length > 0) {
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.ALLOWANCE_TYPE,
          entityId: id,
          changes,
        });
      }
      return toAllowanceTypeDto(after);
    });
  }
}
