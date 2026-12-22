import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { isForeignKeyViolation, isUniqueViolation } from '@api/common/database/prisma-errors';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { PrismaService } from '@api/common/database/prisma.service';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import { PositionQueries } from './position.queries';
import type { PositionDto } from './dto/position.dto';

@Injectable()
export class PositionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly positionQueries: PositionQueries,
  ) {}

  async create(name: string, actor: CurrentUser): Promise<PositionDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      return await this.prisma.transaction(async () => {
        const created = await this.prisma.position.create({ data: { name } });
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.POSITION,
          entityId: created.id,
          changes: listChanges(null, { name }),
        });
        return { id: created.id, name: created.name, employeeCount: 0 };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A position with this name exists');
      }
      throw error;
    }
  }

  async rename(id: string, name: string, actor: CurrentUser): Promise<PositionDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      await this.prisma.transaction(async () => {
        const before = await this.prisma.position.findUnique({ where: { id } });
        if (before === null) {
          throw new NotFoundException('No such position');
        }
        await this.prisma.position.update({ where: { id }, data: { name } });
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.POSITION,
          entityId: id,
          changes: listChanges({ name: before.name }, { name }),
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A position with this name exists');
      }
      throw error;
    }
    return this.positionQueries.get(id);
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      await this.prisma.transaction(async () => {
        const position = await this.prisma.position.findUnique({ where: { id } });
        if (position === null) {
          throw new NotFoundException('No such position');
        }
        await this.prisma.position.delete({ where: { id } });
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.POSITION,
          entityId: id,
          changes: listChanges({ name: position.name }, null),
        });
      });
    } catch (error) {
      // The database refuses to delete a row that others still point to.
      if (isForeignKeyViolation(error)) {
        throw new BusinessException(
          AdministrationErrorCode.POSITION_IN_USE,
          'Employees still hold the position',
        );
      }
      throw error;
    }
  }
}
