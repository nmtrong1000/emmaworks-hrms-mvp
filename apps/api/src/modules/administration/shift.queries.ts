import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { formatDay, getToday, parseDay } from '@api/common/datetime/date';
import { toTimeOfDay } from '@api/common/datetime/time';
import { type SortReaders, sortItems } from '@api/common/http/list-query';
import { Paged } from '@api/common/http/paged';
import { Prisma, type Shift } from '@api/generated/prisma/client';
import type { ListShiftsQueryDto, ShiftDto, ShiftSortField } from './dto/shift.dto';

const SORT_READERS: SortReaders<ShiftSortField, ShiftDto> = {
  name: ({ name }) => name,
  startTime: ({ startTime }) => startTime,
  employeeCount: ({ employeeCount }) => employeeCount,
};

export function toShiftDto(shift: Shift, employeeCount: number): ShiftDto {
  return {
    id: shift.id,
    name: shift.name,
    startTime: toTimeOfDay(shift.startMinute),
    endTime: toTimeOfDay(shift.endMinute),
    employeeCount,
  };
}

function pickShiftOn<T extends { effectiveFrom: Date }>(
  assignments: readonly T[],
  day: string,
): T | undefined {
  return assignments.find((assignment) => formatDay(assignment.effectiveFrom) <= day);
}

@Injectable()
export class ShiftQueries {
  constructor(private readonly prisma: PrismaService) {}

  /** Sorted in memory: the number of employees is worked out, and a company has few shifts. */
  async list(query: ListShiftsQueryDto): Promise<Paged<ShiftDto>> {
    const where: Prisma.ShiftWhereInput =
      query.q === undefined
        ? {}
        : { id: { in: await findIdsByText(this.prisma, 'shifts', ['name'], query.q) } };
    const [shifts, counts] = await Promise.all([
      this.prisma.shift.findMany({ where, orderBy: { name: 'asc' } }),
      this.countEmployeesByShift(getToday(new Date())),
    ]);
    const items = shifts.map((shift) => toShiftDto(shift, counts.get(shift.id) ?? 0));
    return Paged.slice(sortItems(items, query.sort, SORT_READERS), query);
  }

  async get(id: string): Promise<ShiftDto> {
    const [shift, counts] = await Promise.all([
      this.prisma.shift.findUnique({ where: { id } }),
      this.countEmployeesByShift(getToday(new Date())),
    ]);
    if (shift === null) {
      throw new NotFoundException('No such shift');
    }
    return toShiftDto(shift, counts.get(id) ?? 0);
  }

  private async countEmployeesByShift(day: string): Promise<Map<string, number>> {
    const assignments = await this.prisma.shiftAssignment.findMany({
      where: { effectiveFrom: { lte: parseDay(day) } },
      select: { employeeId: true, shiftId: true, effectiveFrom: true },
      orderBy: { effectiveFrom: 'desc' },
    });
    const byEmployee = new Map<string, typeof assignments>();
    for (const assignment of assignments) {
      byEmployee.set(assignment.employeeId, [
        ...(byEmployee.get(assignment.employeeId) ?? []),
        assignment,
      ]);
    }
    const counts = new Map<string, number>();
    for (const own of byEmployee.values()) {
      const current = pickShiftOn(own, day);
      if (current !== undefined) {
        counts.set(current.shiftId, (counts.get(current.shiftId) ?? 0) + 1);
      }
    }
    return counts;
  }
}
