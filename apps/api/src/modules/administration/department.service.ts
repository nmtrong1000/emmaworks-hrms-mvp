import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { isForeignKeyViolation, isUniqueViolation } from '@api/common/database/prisma-errors';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { PrismaService } from '@api/common/database/prisma.service';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { AdministrationErrorCode } from './administration.errors';
import { AdministrationQueries } from './administration.queries';
import { DepartmentQueries } from './department.queries';
import type { DepartmentDto } from './dto/department.dto';

@Injectable()
export class DepartmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly departmentQueries: DepartmentQueries,
  ) {}

  async create(name: string, actor: CurrentUser): Promise<DepartmentDto> {
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      return await this.prisma.$transaction(async (client) => {
        const created = await client.department.create({ data: { name } });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.DEPARTMENT,
          entityId: created.id,
          changes: listChanges(null, { name }),
        });
        return { id: created.id, name: created.name, employeeCount: 0 };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A department with this name exists');
      }
      throw error;
    }
  }

  async rename(id: string, name: string, actor: CurrentUser): Promise<DepartmentDto> {
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      await this.prisma.$transaction(async (client) => {
        const before = await client.department.findUnique({ where: { id } });
        if (before === null) {
          throw new NotFoundException('No such department');
        }
        await client.department.update({ where: { id }, data: { name } });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.DEPARTMENT,
          entityId: id,
          changes: listChanges({ name: before.name }, { name }),
        });
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('A department with this name exists');
      }
      throw error;
    }
    return this.departmentQueries.get(id);
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      await this.prisma.$transaction(async (client) => {
        const department = await client.department.findUnique({ where: { id } });
        if (department === null) {
          throw new NotFoundException('No such department');
        }
        await client.department.delete({ where: { id } });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.DELETE,
          entityType: AuditEntityType.DEPARTMENT,
          entityId: id,
          changes: listChanges({ name: department.name }, null),
        });
      });
    } catch (error) {
      // The database refuses to delete a row that others still point to.
      if (isForeignKeyViolation(error)) {
        throw new BusinessException(
          AdministrationErrorCode.DEPARTMENT_IN_USE,
          'Employees still belong to the department',
        );
      }
      throw error;
    }
  }
}
