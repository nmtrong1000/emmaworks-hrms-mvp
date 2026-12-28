import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { Paged } from '@api/common/http/paged';
import type { ContractTemplate } from '@api/generated/prisma/client';
import { ContractTemplateKind } from '@api/generated/prisma/enums';
import type {
  ContractTemplateDto,
  ListContractTemplatesQueryDto,
} from './dto/contract-template.dto';

export function getTemplateKey(fileId: string): string {
  return `contract-templates/${fileId}`;
}

export function toContractTemplateDto(
  kind: ContractTemplateKind,
  template: ContractTemplate | null,
): ContractTemplateDto {
  return {
    kind,
    file:
      template === null
        ? null
        : { fileName: template.fileName, uploadedAt: template.updatedAt.toISOString() },
  };
}

@Injectable()
export class ContractTemplateQueries {
  constructor(private readonly prisma: PrismaService) {}

  /** Every kind, those without a template included. */
  async list(query: ListContractTemplatesQueryDto): Promise<Paged<ContractTemplateDto>> {
    const templates = await this.prisma.contractTemplate.findMany();
    const items = Object.values(ContractTemplateKind).map((kind) =>
      toContractTemplateDto(kind, templates.find((each) => each.kind === kind) ?? null),
    );
    return Paged.slice(items, query);
  }
}
