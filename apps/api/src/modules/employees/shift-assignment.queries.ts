import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, toDayFilter } from '@api/common/datetime/date';
import { toTimeOfDay } from '@api/common/datetime/time';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import { Prisma } from '@api/generated/prisma/client';
import type {
  AssignmentSortField,
  ListShiftAssignmentsQueryDto,
  ShiftAssignmentDto,
} from './dto/shift-assignment.dto';

const ASSIGNMENT_SORT_COLUMNS: SortColumns<
  AssignmentSortField,
  Prisma.ShiftAssignmentOrderByWithRelationInput
> = {
  shiftName: (direction) => ({ shift: { name: direction } }),
  effectiveFrom: (direction) => ({ effectiveFrom: direction }),
};

export const SHIFT_TIMES = { select: { name: true, startMinute: true, endMinute: true } } as const;

export type AssignmentWithShift = Prisma.ShiftAssignmentGetPayload<{
  include: { shift: typeof SHIFT_TIMES };
}>;

export function toAssignmentDto(assignment: AssignmentWithShift): ShiftAssignmentDto {
  return {
    id: assignment.id,
    effectiveFrom: formatDay(assignment.effectiveFrom),
    shiftId: assignment.shiftId,
    shiftName: assignment.shift.name,
    startTime: toTimeOfDay(assignment.shift.startMinute),
    endTime: toTimeOfDay(assignment.shift.endMinute),
  };
}

@Injectable()
export class ShiftAssignmentQueries {
  constructor(private readonly prisma: PrismaService) {}

  async listAssignments(
    employeeId: string,
    query: ListShiftAssignmentsQueryDto,
  ): Promise<Paged<ShiftAssignmentDto>> {
    await this.findEmployee(employeeId);
    const where: Prisma.ShiftAssignmentWhereInput = {
      employeeId,
      effectiveFrom: toDayFilter(query),
      AND: [
        { shiftId: { in: query.shiftId } },
        query.q === undefined
          ? {}
          : { shiftId: { in: await findIdsByText(this.prisma, 'shifts', ['name'], query.q) } },
      ],
    };
    const [assignments, total] = await Promise.all([
      this.prisma.shiftAssignment.findMany({
        where,
        include: { shift: SHIFT_TIMES },
        orderBy: buildOrderBy(query.sort, ASSIGNMENT_SORT_COLUMNS, [{ effectiveFrom: 'desc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.shiftAssignment.count({ where }),
    ]);
    return Paged.of(assignments.map(toAssignmentDto), total, query);
  }

  async findEmployee(id: string) {
    const employee = await this.prisma.employee.findUnique({
      where: { id },
      select: { id: true, status: true },
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
    return employee;
  }

  async get(id: string): Promise<ShiftAssignmentDto> {
    const assignment = await this.prisma.shiftAssignment.findUniqueOrThrow({
      where: { id },
      include: { shift: SHIFT_TIMES },
    });
    return toAssignmentDto(assignment);
  }
}
