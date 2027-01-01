import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { AllowanceType, Prisma } from '@api/generated/prisma/client';
import type {
  AllowanceTypeDto,
  AllowanceTypeSortField,
  ListAllowanceTypesQueryDto,
} from './dto/allowance-type.dto';

const SORT_COLUMNS: SortColumns<
  AllowanceTypeSortField,
  Prisma.AllowanceTypeOrderByWithRelationInput
> = {
  name: (direction) => ({ name: direction }),
  active: (direction) => ({ active: direction }),
};

export function toAllowanceTypeDto(type: AllowanceType): AllowanceTypeDto {
  return {
    id: type.id,
    name: type.name,
    active: type.active,
    taxable: type.taxable,
    taxFreeLimit: type.taxFreeLimit?.toFixed(0) ?? null,
    inInsuranceSalary: type.inInsuranceSalary,
  };
}

@Injectable()
export class AllowanceTypeQueries {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: ListAllowanceTypesQueryDto): Promise<Paged<AllowanceTypeDto>> {
    const where: Prisma.AllowanceTypeWhereInput = {
      active: query.active,
      id:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'allowance_types', ['name'], query.q) },
    };
    const [types, total] = await Promise.all([
      this.prisma.allowanceType.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ name: 'asc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.allowanceType.count({ where }),
    ]);
    return Paged.of(types.map(toAllowanceTypeDto), total, query);
  }
}
