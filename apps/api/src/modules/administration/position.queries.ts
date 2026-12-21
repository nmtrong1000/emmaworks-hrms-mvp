import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { Prisma } from '@api/generated/prisma/client';
import type { PositionDto } from './dto/position.dto';
import type { ListUnitsQueryDto, UnitSortField } from './dto/list-units.dto';

const SORT_COLUMNS: SortColumns<UnitSortField, Prisma.PositionOrderByWithRelationInput> = {
  name: (direction) => ({ name: direction }),
  employeeCount: (direction) => ({ employees: { _count: direction } }),
};

const WITH_EMPLOYEE_COUNT = { _count: { select: { employees: true } } } as const;

function toPositionDto({
  id,
  name,
  _count,
}: Prisma.PositionGetPayload<{ include: typeof WITH_EMPLOYEE_COUNT }>): PositionDto {
  return { id, name, employeeCount: _count.employees };
}

@Injectable()
export class PositionQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListUnitsQueryDto): Promise<Paged<PositionDto>> {
    const where: Prisma.PositionWhereInput =
      query.q === undefined
        ? {}
        : { id: { in: await findIdsByText(this.prisma, 'positions', ['name'], query.q) } };
    const [items, total] = await Promise.all([
      this.prisma.position.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ name: 'asc' }]),
        include: WITH_EMPLOYEE_COUNT,
        ...getPageWindow(query),
      }),
      this.prisma.position.count({ where }),
    ]);
    return Paged.of(items.map(toPositionDto), total, query);
  }

  async get(id: string): Promise<PositionDto> {
    const position = await this.prisma.position.findUnique({
      where: { id },
      include: WITH_EMPLOYEE_COUNT,
    });
    if (position === null) {
      throw new NotFoundException('No such position');
    }
    return toPositionDto(position);
  }
}
