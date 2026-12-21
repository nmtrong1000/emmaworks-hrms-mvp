import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { Prisma } from '@api/generated/prisma/client';
import type { DepartmentDto } from './dto/department.dto';
import type { ListUnitsQueryDto, UnitSortField } from './dto/list-units.dto';

const SORT_COLUMNS: SortColumns<UnitSortField, Prisma.DepartmentOrderByWithRelationInput> = {
  name: (direction) => ({ name: direction }),
  employeeCount: (direction) => ({ employees: { _count: direction } }),
};

const WITH_EMPLOYEE_COUNT = { _count: { select: { employees: true } } } as const;

function toDepartmentDto({
  id,
  name,
  _count,
}: Prisma.DepartmentGetPayload<{ include: typeof WITH_EMPLOYEE_COUNT }>): DepartmentDto {
  return { id, name, employeeCount: _count.employees };
}

@Injectable()
export class DepartmentQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListUnitsQueryDto): Promise<Paged<DepartmentDto>> {
    const where: Prisma.DepartmentWhereInput =
      query.q === undefined
        ? {}
        : { id: { in: await findIdsByText(this.prisma, 'departments', ['name'], query.q) } };
    const [items, total] = await Promise.all([
      this.prisma.department.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ name: 'asc' }]),
        include: WITH_EMPLOYEE_COUNT,
        ...getPageWindow(query),
      }),
      this.prisma.department.count({ where }),
    ]);
    return Paged.of(items.map(toDepartmentDto), total, query);
  }

  async get(id: string): Promise<DepartmentDto> {
    const department = await this.prisma.department.findUnique({
      where: { id },
      include: WITH_EMPLOYEE_COUNT,
    });
    if (department === null) {
      throw new NotFoundException('No such department');
    }
    return toDepartmentDto(department);
  }
}
