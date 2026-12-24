import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { canEdit, isSelfApproval } from '@api/common/auth/approver';
import { findAccountId, getApprover } from '@api/common/auth/current-account';
import type { CurrentUser } from '@api/common/auth/current-user';
import { AuditLogService } from '@api/common/audit-log/audit-log.service';
import { PrismaService } from '@api/common/database/prisma.service';
import { FileService } from '@api/common/files/file.service';
import { BusinessException } from '@api/common/http/http-exception.filter';
import { type EmployeeDocument, Prisma } from '@api/generated/prisma/client';
import { AuditAction, AuditEntityType } from '@api/generated/prisma/enums';
import {
  type CreateDocumentDto,
  type CreateDocumentUploadDto,
  DOCUMENT_CONTENT_TYPES,
  DOCUMENT_MAX_BYTES,
  type DocumentContentType,
  type DocumentUploadDto,
  type EmployeeDocumentDto,
} from './dto/employee-document.dto';
import { CONTRACT_CHANGE_KEY } from '@api/modules/employees/helpers/personal-details';
import { EmployeesErrorCode } from './employees.errors';
import {
  EmployeeDocumentQueries,
  getDocumentKey,
  getDocumentFolder,
  getExpiry,
  toDocumentDto,
} from './employee-document.queries';

/** A file in the employee's folder; its id is the id of the document it is or becomes. */
export type KeptFile = Pick<
  EmployeeDocument,
  'id' | 'type' | 'fileName' | 'contentType' | 'sizeBytes'
>;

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
    private readonly employeeDocumentQueries: EmployeeDocumentQueries,
  ) {}

  async createUpload(
    employeeId: string,
    input: CreateDocumentUploadDto,
    actor: CurrentUser,
  ): Promise<DocumentUploadDto> {
    await this.employeeDocumentQueries.findEmployeeId(employeeId);
    await this.refuseNotEditable(employeeId, actor);
    return this.createUploadForm(input);
  }

  /** For a document of the user's own profile change request. */
  async createOwnUpload(
    input: CreateDocumentUploadDto,
    user: CurrentUser,
  ): Promise<DocumentUploadDto> {
    await this.employeeDocumentQueries.requireOwnEmployeeId(user);
    return this.createUploadForm(input);
  }

  private async createUploadForm(input: CreateDocumentUploadDto): Promise<DocumentUploadDto> {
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
    await this.refuseNotEditable(employeeId, actor);
    const file = await this.keepUpload(employeeId, input);
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      return toDocumentDto(
        await this.prisma.transaction(() => this.addDocument(employeeId, file, actorAccountId)),
      );
    } catch (error) {
      // No row points at the file, so it would never be shown or deleted.
      await this.files.deleteFile(getDocumentKey(employeeId, file.id));
      throw error;
    }
  }

  /** Checks an uploaded file and moves it to the employee's folder, under a new document id. */
  async keepUpload(employeeId: string, input: CreateDocumentDto): Promise<KeptFile> {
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
    await this.files.moveFile(input.uploadKey, getDocumentKey(employeeId, id));
    return {
      id,
      type: input.type,
      fileName: input.fileName,
      contentType: file.contentType,
      sizeBytes: file.sizeBytes,
    };
  }

  async addDocument(
    employeeId: string,
    file: KeptFile,
    actorAccountId: string | null,
  ): Promise<EmployeeDocument> {
    const { id, type, fileName, contentType, sizeBytes } = file;
    const created = await this.prisma.employeeDocument.create({
      data: {
        id,
        employeeId,
        type,
        fileName,
        contentType,
        sizeBytes,
        uploadedByAccountId: actorAccountId,
      },
    });
    await this.auditLog.record({
      actorAccountId,
      action: AuditAction.CREATE,
      entityType: AuditEntityType.EMPLOYEE_DOCUMENT,
      entityId: id,
      employeeId,
      changes: [
        { field: 'type', old: null, new: type },
        { field: 'fileName', old: null, new: fileName },
      ],
    });
    return created;
  }

  /** Deletes the row, not the file. */
  async removeDocument(
    document: Pick<EmployeeDocument, 'id' | 'employeeId' | 'type' | 'fileName'>,
    actorAccountId: string | null,
  ): Promise<void> {
    await this.prisma.employeeDocument.delete({ where: { id: document.id } });
    await this.auditLog.record({
      actorAccountId,
      action: AuditAction.DELETE,
      entityType: AuditEntityType.EMPLOYEE_DOCUMENT,
      entityId: document.id,
      employeeId: document.employeeId,
      changes: [
        { field: 'type', old: document.type, new: null },
        { field: 'fileName', old: document.fileName, new: null },
      ],
    });
  }

  async deleteDocument(employeeId: string, documentId: string, actor: CurrentUser): Promise<void> {
    const document = await this.employeeDocumentQueries.findDocument(employeeId, documentId);
    await this.refuseNotEditable(employeeId, actor);
    const actorAccountId = await findAccountId(this.prisma, actor);
    // The file first: if S3 fails, the document stays and HR tries again. So a profile has a file
    // only while it has its row, which deleteFilesOf relies on.
    await this.files.deleteFile(getDocumentKey(employeeId, document.id));
    await this.prisma.transaction(() => this.removeDocument(document, actorAccountId));
  }

  async deleteFilesOf(employeeIds: readonly string[]): Promise<void> {
    // A file reaches a profile's folder only together with the row of a document, of a contract or of
    // a profile change request, so a profile without them has no files and needs no call to S3.
    const withFiles = await this.prisma.employee.findMany({
      where: {
        id: { in: [...employeeIds] },
        OR: [
          { documents: { some: {} } },
          { changeRequests: { some: { documents: { some: {} } } } },
          { contracts: { some: { versions: { some: { signedCopyFileId: { not: null } } } } } },
          {
            changeRequests: {
              some: {
                proposedValues: { path: [CONTRACT_CHANGE_KEY], not: Prisma.AnyNull },
              },
            },
          },
        ],
      },
      select: { id: true },
    });
    for (const { id } of withFiles) {
      await this.files.deleteFolder(getDocumentFolder(id));
    }
  }

  private async refuseNotEditable(employeeId: string, actor: CurrentUser): Promise<void> {
    const approver = await getApprover(this.prisma, actor);
    if (!canEdit(approver, employeeId)) {
      throw new BusinessException(
        isSelfApproval(approver, employeeId)
          ? EmployeesErrorCode.OWN_DOCUMENTS
          : EmployeesErrorCode.NOT_EDITABLE,
        'The data of this person is not changed directly by you',
      );
    }
  }
}
