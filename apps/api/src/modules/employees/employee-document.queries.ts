import { Injectable, NotFoundException } from '@nestjs/common';
import type { CurrentUser } from '@api/common/auth/current-user';
import { PrismaService } from '@api/common/database/prisma.service';
import { findIdsByText } from '@api/common/database/text-search';
import { toMomentFilter } from '@api/common/datetime/date';
import { FileService, LINK_VALID_SECONDS } from '@api/common/files/file.service';
import { type SortColumns, buildOrderBy } from '@api/common/http/list-query';
import { Paged, getPageWindow } from '@api/common/http/paged';
import type { EmployeeDocument, Prisma } from '@api/generated/prisma/client';
import {
  type DocumentSortField,
  type DownloadLinkDto,
  type EmployeeDocumentDto,
  type ListDocumentsQueryDto,
} from './dto/employee-document.dto';
import { AdministrationQueries } from '@api/modules/administration/administration.queries';

export function getDocumentKey(employeeId: string, documentId: string): string {
  return `${getDocumentFolder(employeeId)}${documentId}`;
}

export function getDocumentFolder(employeeId: string): string {
  return `employees/${employeeId}/`;
}

export function getExpiry(): string {
  return new Date(Date.now() + LINK_VALID_SECONDS * 1000).toISOString();
}

export function toDocumentDto(document: EmployeeDocument): EmployeeDocumentDto {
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
export class EmployeeDocumentQueries {
  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileService,
    private readonly administrationQueries: AdministrationQueries,
  ) {}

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

  private async requireOwnEmployeeId(user: CurrentUser): Promise<string> {
    const employeeId = await this.administrationQueries.getEmployeeIdOf(user);
    if (employeeId === null) {
      throw new NotFoundException('You have no employee profile');
    }
    return employeeId;
  }

  async findEmployeeId(employeeId: string): Promise<void> {
    const employee = await this.prisma.employee.findUnique({
      where: { id: employeeId },
      select: { id: true },
    });
    if (employee === null) {
      throw new NotFoundException('No such employee');
    }
  }

  async findDocument(employeeId: string, documentId: string): Promise<EmployeeDocument> {
    const document = await this.prisma.employeeDocument.findFirst({
      where: { id: documentId, employeeId },
    });
    if (document === null) {
      throw new NotFoundException('No such document');
    }
    return document;
  }
}
