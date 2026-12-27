import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import type { CompanyDetailsDto } from './dto/company-details.dto';

@Injectable()
export class CompanyDetailsQueries {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<CompanyDetailsDto> {
    const saved = await this.prisma.companyDetails.findFirst();
    return {
      name: saved?.name ?? null,
      taxCode: saved?.taxCode ?? null,
      address: saved?.address ?? null,
      legalRepresentative: saved?.legalRepresentative ?? null,
      legalRepresentativeTitle: saved?.legalRepresentativeTitle ?? null,
    };
  }
}
