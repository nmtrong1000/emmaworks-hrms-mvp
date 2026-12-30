import { randomUUID } from 'node:crypto';
import { Injectable, NotFoundException } from '@nestjs/common';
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
export type StoredFile = Pick<
  EmployeeDocument,
  'id' | 'type' | 'fileName' | 'contentType' | 'sizeBytes'
>;

// Each file takes three calls to S3; a request must end within the 10 seconds of the Lambda.
const FILES_AT_ONCE = 25;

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
    const file = await this.storeUploadedFile(employeeId, input);
    const actorAccountId = await findAccountId(this.prisma, actor);
    try {
      await this.prisma.transaction(() =>
        this.createDocumentRecords(employeeId, [file], actorAccountId),
      );
    } catch (error) {
      // No row points at the file, so it would never be shown or deleted.
      await this.files.deleteFile(getDocumentKey(employeeId, file.id));
      throw error;
    }
    return toDocumentDto(await this.employeeDocumentQueries.findDocument(employeeId, file.id));
  }

  /** Checks an uploaded file and moves it to the employee's folder, under a new document id. */
  async storeUploadedFile(employeeId: string, input: CreateDocumentDto): Promise<StoredFile> {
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

  /** Checks and moves the uploaded files side by side; stores every file or none. */
  async storeUploadedFiles(
    employeeId: string,
    inputs: readonly CreateDocumentDto[],
  ): Promise<StoredFile[]> {
    const stored: StoredFile[] = [];
    for (let start = 0; start < inputs.length; start += FILES_AT_ONCE) {
      const results = await Promise.allSettled(
        inputs
          .slice(start, start + FILES_AT_ONCE)
          .map((input) => this.storeUploadedFile(employeeId, input)),
      );
      stored.push(
        ...results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])),
      );
      const failed = results.find((result) => result.status === 'rejected');
      if (failed !== undefined) {
        await this.deleteStoredFiles(employeeId, stored);
        throw failed.reason;
      }
    }
    return stored;
  }

  async deleteStoredFiles(
    employeeId: string,
    files: readonly { readonly id: string }[],
  ): Promise<void> {
    await this.files.deleteFiles(files.map(({ id }) => getDocumentKey(employeeId, id)));
  }

  async createDocumentRecords(
    employeeId: string,
    files: readonly StoredFile[],
    actorAccountId: string | null,
  ): Promise<void> {
    await this.prisma.employeeDocument.createMany({
      data: files.map(({ id, type, fileName, contentType, sizeBytes }) => ({
        id,
        employeeId,
        type,
        fileName,
        contentType,
        sizeBytes,
        uploadedByAccountId: actorAccountId,
      })),
    });
    await this.auditLog.recordMany(
      files.map(({ id, type, fileName }) => ({
        actorAccountId,
        action: AuditAction.CREATE,
        entityType: AuditEntityType.EMPLOYEE_DOCUMENT,
        entityId: id,
        employeeId,
        changes: [
          { field: 'type', old: null, new: type },
          { field: 'fileName', old: null, new: fileName },
        ],
      })),
    );
  }

  /** Deletes only the database rows; the files stay in S3. */
  async deleteDocumentRecords(
    documents: readonly Pick<EmployeeDocument, 'id' | 'employeeId' | 'type' | 'fileName'>[],
    actorAccountId: string | null,
  ): Promise<void> {
    const { count } = await this.prisma.employeeDocument.deleteMany({
      where: { id: { in: documents.map(({ id }) => id) } },
    });
    if (count < documents.length) {
      throw new NotFoundException('No such document');
    }
    await this.auditLog.recordMany(
      documents.map(({ id, employeeId, type, fileName }) => ({
        actorAccountId,
        action: AuditAction.DELETE,
        entityType: AuditEntityType.EMPLOYEE_DOCUMENT,
        entityId: id,
        employeeId,
        changes: [
          { field: 'type', old: type, new: null },
          { field: 'fileName', old: fileName, new: null },
        ],
      })),
    );
  }

  async deleteDocument(employeeId: string, documentId: string, actor: CurrentUser): Promise<void> {
    const document = await this.employeeDocumentQueries.findDocument(employeeId, documentId);
    await this.refuseNotEditable(employeeId, actor);
    const actorAccountId = await findAccountId(this.prisma, actor);
    // The file first: if S3 fails, the document stays and HR tries again. So a profile has a file
    // only while it has its row, which deleteAllFilesOfEmployees relies on.
    await this.files.deleteFile(getDocumentKey(employeeId, document.id));
    await this.prisma.transaction(() => this.deleteDocumentRecords([document], actorAccountId));
  }

  async deleteAllFilesOfEmployees(employeeIds: readonly string[]): Promise<void> {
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
