import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService } from '@api/common/files/file.service';
import { Paged } from '@api/common/http/paged';
import type { ContractTemplate } from '@api/generated/prisma/client';
import { ContractTemplateKind } from '@api/generated/prisma/enums';
import { getExpiry } from './contract.queries';
import type {
  ContractTemplateDto,
  ListContractTemplatesQueryDto,
  TemplateDownloadDto,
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
  ) {}

  /** Every kind, those without a template included. */
  async list(query: ListContractTemplatesQueryDto): Promise<Paged<ContractTemplateDto>> {
    const templates = await this.prisma.contractTemplate.findMany();
    const items = Object.values(ContractTemplateKind).map((kind) =>
      toContractTemplateDto(kind, templates.find((each) => each.kind === kind) ?? null),
    );
    return Paged.slice(items, query);
  }

  async createDownloadLink(kind: ContractTemplateKind): Promise<TemplateDownloadDto> {
    const template = await this.prisma.contractTemplate.findUnique({ where: { kind } });
    if (template === null) {
      throw new NotFoundException('No such template');
    }
    const url = await this.files.createDownloadUrl(
      getTemplateKey(template.fileId),
      template.fileName,
    );
    return { url, expiresAt: getExpiry(), tagMap: template.tagMap };
  }
}
