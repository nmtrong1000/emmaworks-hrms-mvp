import { Injectable } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import {
  AuditLogService,
  type AuditValue,
  listChanges,
} from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import type { CompanyDetailsDto, SaveCompanyDetailsDto } from './dto/company-details.dto';

// The same id for every save, so there is never a second row.
const COMPANY_DETAILS_ID = '00000000-0000-4000-8000-000000000001';

function toSnapshot(details: SaveCompanyDetailsDto): Record<string, AuditValue> {
  return {
    companyName: details.name,
    taxCode: details.taxCode,
    companyAddress: details.address,
    legalRepresentative: details.legalRepresentative,
    legalRepresentativeTitle: details.legalRepresentativeTitle,
  };
}

@Injectable()
export class CompanyDetailsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async save(input: SaveCompanyDetailsDto, actor: CurrentUser): Promise<CompanyDetailsDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    const { name, taxCode, address, legalRepresentative, legalRepresentativeTitle } = input;
    const details = { name, taxCode, address, legalRepresentative, legalRepresentativeTitle };
    await this.prisma.transaction(async () => {
      const where = { id: COMPANY_DETAILS_ID };
      const before = await this.prisma.companyDetails.findUnique({ where });
      await this.prisma.companyDetails.upsert({
        where,
        create: { ...where, ...details },
        update: details,
      });
      const changes = listChanges(before === null ? null : toSnapshot(before), toSnapshot(details));
      if (changes.length > 0) {
        await this.auditLog.record({
          actorAccountId,
          action: before === null ? AuditAction.CREATE : AuditAction.UPDATE,
          entityType: AuditEntityType.COMPANY_DETAILS,
          entityId: COMPANY_DETAILS_ID,
          changes,
        });
      }
    });
    return details;
  }
}
