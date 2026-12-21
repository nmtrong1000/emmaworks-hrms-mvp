import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { canApprove } from '@api/modules/administration/administration.queries';
import {
  type CreateDocumentDto,
  type CreateDocumentUploadDto,
  DOCUMENT_CONTENT_TYPES,
  DOCUMENT_MAX_BYTES,
  type DocumentContentType,
  type DocumentUploadDto,
  type EmployeeDocumentDto,
} from './dto/employee-document.dto';
import { EmployeesErrorCode } from './employees.errors';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';
import {
  EmployeeDocumentQueries,
  getDocumentKey,
  getDocumentFolder,
  getExpiry,
  toDocumentDto,
} from './employee-document.queries';

function isAllowedContentType(value: string): value is DocumentContentType {
  return Object.hasOwn(DOCUMENT_CONTENT_TYPES, value);
}

function isOfContentType(fileName: string, contentType: DocumentContentType): boolean {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return DOCUMENT_CONTENT_TYPES[contentType].some((allowed) => allowed === extension);
}

@Injectable()
export class EmployeeDocumentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly auditLog: AuditLogService,
    private readonly administrationQueries: AdministrationQueries,
    private readonly employeeDocumentQueries: EmployeeDocumentQueries,
  ) {}

  async createUpload(
    employeeId: string,
    input: CreateDocumentUploadDto,
    actor: CurrentUser,
  ): Promise<DocumentUploadDto> {
    await this.employeeDocumentQueries.findEmployeeId(employeeId);
    await this.refuseOwnDocuments(employeeId, actor);
    if (!isOfContentType(input.fileName, input.contentType)) {
      throw new BusinessException(
        EmployeesErrorCode.DOCUMENT_INVALID,
        'The file name does not fit the content type',
      );
    }
    const uploadKey = `uploads/${randomUUID()}`;
    const form = await this.files.createUploadForm(
      uploadKey,
      input.contentType,
      DOCUMENT_MAX_BYTES,
    );
    return { uploadKey, url: form.url, fields: { ...form.fields }, expiresAt: getExpiry() };
  }

  async createDocument(
    employeeId: string,
    input: CreateDocumentDto,
    actor: CurrentUser,
  ): Promise<EmployeeDocumentDto> {
    await this.employeeDocumentQueries.findEmployeeId(employeeId);
    await this.refuseOwnDocuments(employeeId, actor);
    const file = await this.files.findFile(input.uploadKey);
    if (file === null) {
      throw new BusinessException(
        EmployeesErrorCode.DOCUMENT_INVALID,
        'No file was uploaded with this key',
      );
    }
    if (
      file.sizeBytes < 1 ||
      file.sizeBytes > DOCUMENT_MAX_BYTES ||
      !isAllowedContentType(file.contentType) ||
      !isOfContentType(input.fileName, file.contentType)
    ) {
      await this.files.deleteFile(input.uploadKey);
      throw new BusinessException(
        EmployeesErrorCode.DOCUMENT_INVALID,
        'The file is too large or of a type that is not allowed',
      );
    }
    const id = randomUUID();
    const key = getDocumentKey(employeeId, id);
    await this.files.moveFile(input.uploadKey, key);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    try {
      const document = await this.prisma.$transaction(async (client) => {
        const created = await client.employeeDocument.create({
          data: {
            id,
            employeeId,
            type: input.type,
            fileName: input.fileName,
            contentType: file.contentType,
            sizeBytes: file.sizeBytes,
            uploadedByAccountId: actorAccountId,
          },
        });
        await this.auditLog.record(client, {
          actorAccountId,
          action: AuditAction.CREATE,
          entityType: AuditEntityType.EMPLOYEE_DOCUMENT,
          entityId: id,
          employeeId,
          changes: [
            { field: 'type', old: null, new: created.type },
            { field: 'fileName', old: null, new: created.fileName },
          ],
        });
        return created;
      });
      return toDocumentDto(document);
    } catch (error) {
      // No row points at the file, so it would never be shown or deleted.
      await this.files.deleteFile(key);
      throw error;
    }
  }

  async deleteDocument(employeeId: string, documentId: string, actor: CurrentUser): Promise<void> {
    const document = await this.employeeDocumentQueries.findDocument(employeeId, documentId);
    await this.refuseOwnDocuments(employeeId, actor);
    const actorAccountId = await this.administrationQueries.getActorAccountId(actor);
    // The file first: if S3 fails, the document stays and HR tries again. So a profile has a file
    // only while it has its row, which deleteFilesOf relies on.
    await this.files.deleteFile(getDocumentKey(employeeId, document.id));
    await this.prisma.$transaction(async (client) => {
      await client.employeeDocument.delete({ where: { id: document.id } });
      await this.auditLog.record(client, {
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.EMPLOYEE_DOCUMENT,
        entityId: document.id,
        employeeId,
        changes: [
          { field: 'type', old: document.type, new: null },
          { field: 'fileName', old: document.fileName, new: null },
        ],
      });
    });
  }

  async deleteFilesOf(employeeIds: readonly string[]): Promise<void> {
    // A file reaches a profile's folder only together with its row, so a profile without rows
    // has no files and needs no call to S3.
    const withDocuments = await this.prisma.employeeDocument.findMany({
      where: { employeeId: { in: [...employeeIds] } },
      select: { employeeId: true },
      distinct: ['employeeId'],
    });
    for (const { employeeId } of withDocuments) {
      await this.files.deleteFolder(getDocumentFolder(employeeId));
    }
  }

  private async refuseOwnDocuments(employeeId: string, actor: CurrentUser): Promise<void> {
    if (!canApprove(await this.administrationQueries.getApprover(actor), employeeId)) {
      throw new BusinessException(
        EmployeesErrorCode.OWN_DOCUMENTS,
        'Another active HR user manages your documents',
      );
    }
  }
}
