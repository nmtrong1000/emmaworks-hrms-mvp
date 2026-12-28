import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@api/common/database/prisma.service';
import { fillTemplate, loadTemplate } from '@api/common/document-template';
import { FileService } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { ContractTemplateKind } from '@api/generated/prisma/enums';
import { ContractFileQueries } from './contract-file.queries';
import { getTemplateKey } from './contract-template.queries';
import { type ContractPaper, getExpiry } from './contract.queries';
import { ContractsErrorCode } from './contracts.errors';
import type { SignedCopyDownloadLinkDto } from './dto/contract.dto';
import { TEMPLATE_CONTENT_TYPE } from './dto/contract-template.dto';
import { type AppendixValues, type ContractValues, getFields } from './helpers/contract-fields';
import { buildTrialValues } from './helpers/contract-values';

// A lifecycle rule of the bucket deletes the files of this folder after a day.
const EXPORTS_FOLDER = 'exports/';

/** A contract number has slashes, which a file name cannot have. */
function toFileName(text: string): string {
  return `${text.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-')}.docx`;
}

@Injectable()
export class ContractFileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly fileQueries: ContractFileQueries,
  ) {}

  async makeFile(paper: ContractPaper): Promise<SignedCopyDownloadLinkDto> {
    const { kind, isSigned, number, employeeName, values } = await this.fileQueries.getPaper(paper);
    if (isSigned) {
      throw new BusinessException(
        ContractsErrorCode.SIGNED,
        'The signed copy is there, so a new file could differ from it',
      );
    }
    const prefix = kind === ContractTemplateKind.APPENDIX ? 'Phụ lục ' : '';
    return this.fill(kind, values, toFileName(`${prefix}${number} ${employeeName}`));
  }

  async makeTrialFile(kind: ContractTemplateKind): Promise<SignedCopyDownloadLinkDto> {
    const values = buildTrialValues(kind, await this.fileQueries.getCompany());
    return this.fill(kind, values, `xem-thu-${kind.toLowerCase().replaceAll('_', '-')}.docx`);
  }

  /** Both files in one, because a browser can refuse a second download. */
  async makeTemplateZip(kind: ContractTemplateKind): Promise<SignedCopyDownloadLinkDto> {
    const template = await this.prisma.contractTemplate.findUnique({ where: { kind } });
    if (template === null) {
      throw new NotFoundException('No such template');
    }
    // Loaded here, so the other routes do not pay for the zip library at a cold start.
    const { zipTemplate } = await import('./helpers/template-zip.js');
    const { fileName, content } = zipTemplate({
      fileName: template.fileName,
      docx: await this.files.readFile(getTemplateKey(template.fileId)),
      tagMap: template.tagMap,
    });
    return this.saveExport(content, 'application/zip', fileName);
  }

  private async fill(
    kind: ContractTemplateKind,
    values: ContractValues | AppendixValues,
    fileName: string,
  ): Promise<SignedCopyDownloadLinkDto> {
    const template = await this.prisma.contractTemplate.findUnique({ where: { kind } });
    if (template === null) {
      throw new BusinessException(
        ContractsErrorCode.TEMPLATE_MISSING,
        'This kind of contract has no template',
      );
    }
    const { docx } = await fillTemplate({
      template: await loadTemplate({
        docx: await this.files.readFile(getTemplateKey(template.fileId)),
        tagMap: template.tagMap,
        catalog: getFields(kind),
      }),
      data: values,
    });
    return this.saveExport(Buffer.from(docx), TEMPLATE_CONTENT_TYPE, fileName);
  }

  private async saveExport(
    content: Buffer,
    contentType: string,
    fileName: string,
  ): Promise<SignedCopyDownloadLinkDto> {
    const key = `${EXPORTS_FOLDER}${randomUUID()}`;
    await this.files.saveFile(key, contentType, content);
    return { url: await this.files.createDownloadUrl(key, fileName), expiresAt: getExpiry() };
  }
}
