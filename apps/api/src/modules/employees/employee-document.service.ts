import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { toMomentFilter } from '@api/common/datetime/date';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { EmployeeDocument, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import {
  AdministrationService,
  canApprove,
} from '@api/modules/administration/administration.service';
import {
  type CreateDocumentDto,
  type CreateDocumentUploadDto,
  DOCUMENT_CONTENT_TYPES,
  DOCUMENT_MAX_BYTES,
  type DocumentContentType,
  type DocumentSortField,
  type DocumentUploadDto,
  type DownloadLinkDto,
  type EmployeeDocumentDto,
  type ListDocumentsQueryDto,
} from './dto/employee-document.dto';
import { EmployeesErrorCode } from './employees.errors';

export function getDocumentKey(employeeId: string, documentId: string): string {
  return `${getDocumentFolder(employeeId)}${documentId}`;
}

export function getDocumentFolder(employeeId: string): string {
  return `employees/${employeeId}/`;
}

function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

function isAllowedContentType(value: string): value is DocumentContentType {
  return Object.hasOwn(DOCUMENT_CONTENT_TYPES, value);
}

function isOfContentType(fileName: string, contentType: DocumentContentType): boolean {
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

const SORT_COLUMNS: SortColumns<
  DocumentSortField,
  Prisma.EmployeeDocumentOrderByWithRelationInput
> = {
  fileName: (direction) => ({ fileName: direction }),
  type: (direction) => ({ type: direction }),
  createdAt: (direction) => ({ createdAt: direction }),
};

@Injectable()
export class EmployeeDocumentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly auditLog: AuditLogService,
    private readonly administration: AdministrationService,
  ) {}

  async createUpload(
    employeeId: string,
    input: CreateDocumentUploadDto,
    actor: CurrentUser,
  ): Promise<DocumentUploadDto> {
    await this.findEmployeeId(employeeId);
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
    await this.findEmployeeId(employeeId);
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
    query: ListDocumentsQueryDto,
  ): Promise<Paged<EmployeeDocumentDto>> {
    await this.findEmployeeId(employeeId);
    const where: Prisma.EmployeeDocumentWhereInput = {
      employeeId,
      type: { in: query.type },
      createdAt: toMomentFilter(query),
      id:
        query.q === undefined
          ? undefined
          : { in: await findIdsByText(this.prisma, 'employee_documents', ['file_name'], query.q) },
    };
    const [documents, total] = await Promise.all([
      this.prisma.employeeDocument.findMany({
        where,
        orderBy: buildOrderBy(query.sort, SORT_COLUMNS, [{ createdAt: 'desc' }, { id: 'asc' }]),
        ...getPageWindow(query),
      }),
      this.prisma.employeeDocument.count({ where }),
    ]);
    return Paged.of(documents.map(toDocumentDto), total, query);
  }

  async listOwnDocuments(
    user: CurrentUser,
    query: ListDocumentsQueryDto,
  ): Promise<Paged<EmployeeDocumentDto>> {
    return this.listDocuments(await this.requireOwnEmployeeId(user), query);
  }

  async createOwnDownloadLink(user: CurrentUser, documentId: string): Promise<DownloadLinkDto> {
    return this.createDownloadLink(await this.requireOwnEmployeeId(user), documentId);
  }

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
    if (!canApprove(await this.administration.getApprover(actor), employeeId)) {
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
