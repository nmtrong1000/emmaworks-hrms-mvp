import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { findIdsByText } from '@api/common/database/text-search';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { AdministrationService } from '@api/modules/administration/administration.service';
import type { DepartmentDto } from './dto/department.dto';
import type { ListUnitsQueryDto, UnitSortField } from './dto/list-units.dto';
import { EmployeesErrorCode } from './employees.errors';
import { rethrowConflict } from '@api/common/database/prisma-errors';

const SORT_COLUMNS: SortColumns<UnitSortField, Prisma.DepartmentOrderByWithRelationInput> = {
  name: (direction) => ({ name: direction }),
  employeeCount: (direction) => ({ employees: { _count: direction } }),
};

@Injectable()
export class DepartmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  async list(query: ListUnitsQueryDto): Promise<Paged<DepartmentDto>> {
    const where: Prisma.DepartmentWhereInput =
      query.q === undefined
        ? {}
        : { id: { in: await findIdsByText(this.prisma, 'departments', ['name'], query.q) } };
    const [items, total] = await Promise.all([
      this.prisma.department.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ name: 'asc' }]),
        include: { _count: { select: { employees: true } } },
        ...getPageWindow(query),
      }),
      this.prisma.department.count({ where }),
    ]);
    return Paged.of(
      items.map(({ id, name, _count }) => ({ id, name, employeeCount: _count.employees })),
      total,
      query,
    );
  }

  async create(name: string, actor: CurrentUser): Promise<DepartmentDto> {
    const actorAccountId = await this.administration.getActorAccountId(actor);
    return this.prisma
      .$transaction(async (client) => {
        const created = await client.department.create({ data: { name } });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.DEPARTMENT,
          entityId: created.id,
          changes: listChanges(null, { name }),
        });
        return { id: created.id, name: created.name, employeeCount: 0 };
      })
      .catch(rethrowConflict('A department with this name exists'));
  }

  async rename(id: string, name: string, actor: CurrentUser): Promise<DepartmentDto> {
    const actorAccountId = await this.administration.getActorAccountId(actor);
    return this.prisma
      .$transaction(async (client) => {
        const before = await client.department.findUnique({ where: { id } });
        if (before === null) {
          throw new NotFoundException('No such department');
        }
        const updated = await client.department.update({
          where: { id },
          data: { name },
          include: { _count: { select: { employees: true } } },
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.UPDATE,
          entityType: AuditEntityType.DEPARTMENT,
          entityId: id,
          changes: listChanges({ name: before.name }, { name }),
        });
        return { id, name: updated.name, employeeCount: updated._count.employees };
      })
      .catch(rethrowConflict('A department with this name exists'));
  }

  async delete(id: string, actor: CurrentUser): Promise<void> {
    const actorAccountId = await this.administration.getActorAccountId(actor);
    await this.prisma.$transaction(async (client) => {
      const department = await client.department.findUnique({
        where: { id },
        include: { _count: { select: { employees: true } } },
      });
      if (department === null) {
        throw new NotFoundException('No such department');
      }
      if (department._count.employees > 0) {
        throw new BusinessException(
          EmployeesErrorCode.DEPARTMENT_IN_USE,
          'Employees still belong to the department',
        );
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
  }
}
