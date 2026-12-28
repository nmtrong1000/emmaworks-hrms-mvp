import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { findAccountId } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import {
  type TagMap,
  type TemplateErrorReason,
  isTemplateError,
  loadTemplate,
} from '@api/common/document-template';
import { FileService } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import type { ContractTemplate } from '@api/generated/prisma/client';
import {
  AuditAction,
  AuditEntityType,
  type ContractTemplateKind,
} from '@api/generated/prisma/enums';
import { getExpiry } from './contract.queries';
import { getTemplateKey, toContractTemplateDto } from './contract-template.queries';
import { ContractsErrorCode } from './contracts.errors';
import type { SignedCopyUploadDto } from './dto/contract.dto';
import {
  type ContractTemplateDto,
  type ReplaceTemplateDto,
  TEMPLATE_CONTENT_TYPE,
  TEMPLATE_MAX_BYTES,
} from './dto/contract-template.dto';
import { getFields } from './helpers/contract-fields';

const MISMATCH_REASONS: readonly TemplateErrorReason[] = [
  'LOAD_DOCX_TAG_NOT_IN_MAP',
  'LOAD_MAP_TAG_NOT_IN_DOCX',
  'LOAD_OCCURRENCE_COUNT_MISMATCH',
];

/** The fields named in a tag map that is not checked yet. */
function listFields(tagMap: object): string[] {
  const tags: unknown = 'tags' in tagMap ? tagMap.tags : null;
  if (typeof tags !== 'object' || tags === null) {
    return [];
  }
  return Object.values(tags).flatMap((tag: unknown) =>
    typeof tag === 'object' && tag !== null && 'key' in tag && typeof tag.key === 'string'
      ? [tag.key]
      : [],
  );
}

@Injectable()
export class ContractTemplateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly files: FileService,
  ) {}

  async createUpload(): Promise<SignedCopyUploadDto> {
    const uploadKey = `uploads/${randomUUID()}`;
    const form = await this.files.createUploadForm(
      uploadKey,
      TEMPLATE_CONTENT_TYPE,
      TEMPLATE_MAX_BYTES,
    );
    return { uploadKey, url: form.url, fields: { ...form.fields }, expiresAt: getExpiry() };
  }

  async replace(
    kind: ContractTemplateKind,
    { uploadKey, fileName, tagMap: sentTagMap }: ReplaceTemplateDto,
    actor: CurrentUser,
  ): Promise<ContractTemplateDto> {
    const actorAccountId = await findAccountId(this.prisma, actor);
    const tagMap = await this.checkUpload(kind, uploadKey, sentTagMap);
    const fileId = randomUUID();
    await this.files.moveFile(uploadKey, getTemplateKey(fileId));
    try {
      const saved = await this.save({ kind, fileId, fileName, tagMap }, actorAccountId);
      return toContractTemplateDto(kind, saved);
    } catch (error) {
      // No row points at the file, so it would never be used or deleted.
      await this.files.deleteFile(getTemplateKey(fileId));
      throw error;
    }
  }

  /** Returns the checked tag map. A file that is refused is deleted. */
  private async checkUpload(
    kind: ContractTemplateKind,
    uploadKey: string,
    tagMap: object,
  ): Promise<TagMap> {
    const file = await this.files.findFile(uploadKey);
    if (file === null) {
      throw new BusinessException(
        ContractsErrorCode.TEMPLATE_INVALID,
        'No file was uploaded with this key',
      );
    }
    try {
      if (file.sizeBytes > TEMPLATE_MAX_BYTES) {
        throw new BusinessException(
          ContractsErrorCode.TEMPLATE_INVALID,
          'The template is too large',
        );
      }
      const catalog = getFields(kind);
      const unknown = listFields(tagMap).filter((field) => !Object.hasOwn(catalog, field));
      const docx = await this.files.readFile(uploadKey);
      // Two files that do not belong together come first: their fields say nothing about either.
      const template = await loadTemplate({
        docx,
        tagMap,
        catalog: {
          ...catalog,
          ...Object.fromEntries(unknown.map((field) => [field, { type: 'text' as const }])),
        },
      });
      if (unknown.length > 0) {
        throw new BusinessException(
          ContractsErrorCode.TEMPLATE_FIELD_UNKNOWN,
          'The template has fields the system has no data for',
          unknown.map((field) => ({ field, code: 'unknownField' })),
        );
      }
      return template.tagMap;
    } catch (error) {
      if (error instanceof BusinessException) {
        await this.files.deleteFile(uploadKey);
        throw error;
      }
      if (isTemplateError(error)) {
        await this.files.deleteFile(uploadKey);
        throw new BusinessException(
          MISMATCH_REASONS.includes(error.context.reason)
            ? ContractsErrorCode.TEMPLATE_MISMATCH
            : ContractsErrorCode.TEMPLATE_INVALID,
          error.message,
        );
      }
      throw error;
    }
  }

  private save(
    template: Pick<ContractTemplate, 'kind' | 'fileId' | 'fileName'> & { readonly tagMap: TagMap },
    actorAccountId: string | null,
  ): Promise<ContractTemplate> {
    const { kind, fileName } = template;
    return this.prisma.transaction(async () => {
      const before = await this.prisma.contractTemplate.findUnique({ where: { kind } });
      const after = await this.prisma.contractTemplate.upsert({
        where: { kind },
        create: template,
        update: template,
      });
      await this.auditLog.record({
        actorAccountId,
        action: before === null ? AuditAction.CREATE : AuditAction.UPDATE,
        entityType: AuditEntityType.CONTRACT_TEMPLATE,
        entityId: after.id,
        // The kind also when it stays the same: without it the entry does not say which template.
        changes: [
          { field: 'templateKind', old: before?.kind ?? null, new: kind },
          { field: 'templateFile', old: before?.fileName ?? null, new: fileName },
        ],
      });
      // Last: if S3 fails, the old template stays in use.
      if (before !== null) {
        await this.files.deleteFile(getTemplateKey(before.fileId));
      }
      return after;
    });
  }
}
