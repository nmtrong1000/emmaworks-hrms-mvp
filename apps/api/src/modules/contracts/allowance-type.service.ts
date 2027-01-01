import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService, listChanges } from '@api/common/audit-log/audit-log.service';
import { isUniqueViolation } from '@api/common/database/prisma-errors';
import { PrismaService } from '@api/common/database/prisma.service';
import { RequestValidationException } from '@api/common/http/validation';
import type { AllowanceType, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { toAllowanceTypeDto } from './allowance-type.queries';
import type { AllowanceTypeDto, SaveAllowanceTypeDto } from './dto/allowance-type.dto';

function toColumns({ name, taxable, taxFreeLimit, inInsuranceSalary }: SaveAllowanceTypeDto) {
  if (taxable && taxFreeLimit !== null) {
    throw new RequestValidationException([{ field: 'taxFreeLimit', code: 'isEmpty' }]);
  }
  return { name, taxable, taxFreeLimit, inInsuranceSalary };
}

function toSnapshot(type: AllowanceType) {
  const { name, active, taxable, taxFreeLimit, inInsuranceSalary } = toAllowanceTypeDto(type);
  return { name, active, taxable, taxFreeLimit, inInsuranceSalary };
}

@Injectable()
export class AllowanceTypeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async create(input: SaveAllowanceTypeDto, actor: CurrentUser): Promise<AllowanceTypeDto> {
    const data = toColumns(input);
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      return await this.prisma.transaction(async () => {
        const created = await this.prisma.allowanceType.create({ data });
        await this.auditLog.record({
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.ALLOWANCE_TYPE,
          entityId: created.id,
          changes: listChanges(null, toSnapshot(created)),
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

  async update(
    id: string,
    input: SaveAllowanceTypeDto,
    actor: CurrentUser,
  ): Promise<AllowanceTypeDto> {
    try {
      return await this.save(id, toColumns(input), actor);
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
      const changes = listChanges(toSnapshot(before), toSnapshot(after));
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
