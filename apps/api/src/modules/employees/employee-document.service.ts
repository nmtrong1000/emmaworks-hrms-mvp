import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { ListQueryDto, Paged, getPageWindow } from '@api/common/http/paged';
import { JsonLogger } from '@api/common/logging/json-logger';
import type { EmployeeDocument } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import { AdministrationService } from '@api/modules/administration/administration.service';
import {
  type CreateDocumentDto,
  type CreateDocumentUploadDto,
  DOCUMENT_CONTENT_TYPES,
  DOCUMENT_MAX_BYTES,
  type DocumentContentType,
  type DocumentUploadDto,
  type DownloadLinkDto,
  type EmployeeDocumentDto,
} from './dto/employee-document.dto';
import { EmployeesErrorCode } from './employees.errors';

/** Where a document is kept in S3. */
export function getDocumentKey(employeeId: string, documentId: string): string {
  return `${getDocumentFolder(employeeId)}${documentId}`;
}

/** The folder of an employee's documents in S3. */
export function getDocumentFolder(employeeId: string): string {
  return `employees/${employeeId}/`;
}

function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

function isAllowedContentType(value: string): value is DocumentContentType {
  return Object.hasOwn(DOCUMENT_CONTENT_TYPES, value);
}

/** True when the file name ends in an extension of the content type. */
function fitsContentType(fileName: string, contentType: DocumentContentType): boolean {
  const extension = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase();
  return DOCUMENT_CONTENT_TYPES[contentType].some((allowed) => allowed === extension);
}

function toDocumentDto(document: EmployeeDocument): EmployeeDocumentDto {
  return {
    id: document.id,
    employeeId: document.employeeId,
    type: document.type,
    fileName: document.fileName,
    contentType: document.contentType,
    sizeBytes: document.sizeBytes,
    createdAt: document.createdAt.toISOString(),
  };
}

function invalidDocument(message: string): BusinessException {
  return new BusinessException(EmployeesErrorCode.DOCUMENT_INVALID, message);
}

/**
 * Documents on an employee profile (BRD 4.1): HR uploads and deletes them; HR and the employee
 * download them. Files go straight between the browser and S3 (NFR-12, NFR-13).
 */
@Injectable()
export class EmployeeDocumentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
    private readonly logger: JsonLogger,
  ) {}

  /** Step 1: a form the browser posts the file to S3 with. */
  async createUpload(
    employeeId: string,
    input: CreateDocumentUploadDto,
    actor: CurrentUser,
  ): Promise<DocumentUploadDto> {
    await this.findEmployeeId(employeeId);
    await this.refuseOwnDocuments(employeeId, actor);
    if (!fitsContentType(input.fileName, input.contentType)) {
      throw invalidDocument('The file name does not fit the content type');
    }
    const uploadKey = `uploads/${randomUUID()}`;
    const form = await this.files.createUploadForm(
      uploadKey,
      input.contentType,
      DOCUMENT_MAX_BYTES,
    );
    return { uploadKey, url: form.url, fields: { ...form.fields }, expiresAt: getExpiry() };
  }

  /** Step 2, after the browser has posted the file: checks it and adds it to the profile. */
  async createDocument(
    employeeId: string,
    input: CreateDocumentDto,
    actor: CurrentUser,
  ): Promise<EmployeeDocumentDto> {
    await this.findEmployeeId(employeeId);
    await this.refuseOwnDocuments(employeeId, actor);
    const file = await this.files.findFile(input.uploadKey);
    if (file === null) {
      throw invalidDocument('No file was uploaded with this key');
    }
    if (
      file.sizeBytes < 1 ||
      file.sizeBytes > DOCUMENT_MAX_BYTES ||
      !isAllowedContentType(file.contentType) ||
      !fitsContentType(input.fileName, file.contentType)
    ) {
      await this.files.deleteFile(input.uploadKey);
      throw invalidDocument('The file is too large or of a type that is not allowed');
    }
    const id = randomUUID();
    const key = getDocumentKey(employeeId, id);
    await this.files.moveFile(input.uploadKey, key);
    const actorAccountId = await this.administration.getActorAccountId(actor);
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

  async listDocuments(
    employeeId: string,
    query: ListQueryDto,
  ): Promise<Paged<EmployeeDocumentDto>> {
    await this.findEmployeeId(employeeId);
    const where = { employeeId };
    const [documents, total] = await Promise.all([
      this.prisma.employeeDocument.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...getPageWindow(query),
      }),
      this.prisma.employeeDocument.count({ where }),
    ]);
    return Paged.of(documents.map(toDocumentDto), total, query);
  }

  /** The logged-in user's own documents. */
  async listOwnDocuments(
    user: CurrentUser,
    query: ListQueryDto,
  ): Promise<Paged<EmployeeDocumentDto>> {
    return this.listDocuments(await this.requireOwnEmployeeId(user), query);
  }

  async createOwnDownloadLink(user: CurrentUser, documentId: string): Promise<DownloadLinkDto> {
    return this.createDownloadLink(await this.requireOwnEmployeeId(user), documentId);
  }

  /** A link that works for 5 minutes (NFR-13). */
  async createDownloadLink(employeeId: string, documentId: string): Promise<DownloadLinkDto> {
    const document = await this.findDocument(employeeId, documentId);
    const url = await this.files.createDownloadUrl(
      getDocumentKey(employeeId, document.id),
      document.fileName,
    );
    return { url, expiresAt: getExpiry() };
  }

  async deleteDocument(employeeId: string, documentId: string, actor: CurrentUser): Promise<void> {
    const document = await this.findDocument(employeeId, documentId);
    await this.refuseOwnDocuments(employeeId, actor);
    const actorAccountId = await this.administration.getActorAccountId(actor);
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
    try {
      await this.files.deleteFile(getDocumentKey(employeeId, document.id));
    } catch (error) {
      // The row is gone, so nobody reaches the file; the clean-up job deletes the folder later.
      this.logger.writeLogEntry('error', {
        module: 'employees',
        event: 'document.file_not_deleted',
        message: 'The file of a deleted document could not be deleted',
        fields: {
          documentId: document.id,
          errorName: error instanceof Error ? error.name : 'UnknownError',
        },
      });
    }
  }

  /** Deletes every document file of these employees; the rows go with the employees. */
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

  /** True when the user may upload and delete documents on their own profile. */
  canManageOwnDocuments(user: CurrentUser): Promise<boolean> {
    return this.administration.isOnlyActiveHr(user);
  }

  /** HR manages their own documents only as the only active HR user (Open question 6). */
  private async refuseOwnDocuments(employeeId: string, actor: CurrentUser): Promise<void> {
    if ((await this.administration.getEmployeeIdOf(actor)) !== employeeId) {
      return;
    }
    if (!(await this.administration.isOnlyActiveHr(actor))) {
      throw new BusinessException(
        EmployeesErrorCode.OWN_DOCUMENTS,
        'Another active HR user manages your documents',
      );
    }
  }

  private async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await this.administration.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  private async findEmployeeId(employeeId: string): Promise<void> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true },
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
  }

  private async findDocument(employeeId: string, documentId: string): Promise<EmployeeDocument> {
    const document = await this.prisma.employeeDocument.findFirst({
      where: { id: documentId, employeeId },
    });
    if (document === null) {
      throw new NotFoundException('No such document');
    }
    return document;
  }
}
