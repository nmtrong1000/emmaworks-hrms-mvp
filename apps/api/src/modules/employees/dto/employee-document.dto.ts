import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsIn, IsNotEmpty, IsString, Matches, MaxLength } from 'class-validator';
import { DocumentType } from '@api/generated/prisma/enums';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Allowed files, by content type, with their file name extensions (Open question 4). */
export const DOCUMENT_CONTENT_TYPES = {
  'application/pdf': ['pdf'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
} as const satisfies Readonly<Record<string, readonly string[]>>;
export type DocumentContentType = keyof typeof DOCUMENT_CONTENT_TYPES;

/** Largest document, 10 MB (Open question 4). */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

/** A file name without folders or control characters, ending in an allowed extension. */
const FILE_NAME = /^[^\\/\p{Cc}]+\.(pdf|doc|docx|jpg|jpeg|png)$/iu;

export class CreateDocumentUploadDto {
  @ApiProperty({ maxLength: 200, example: 'hop-dong-NV001.pdf' })
  @Transform(trim)
  @IsString()
  @MaxLength(200)
  @Matches(FILE_NAME)
  readonly fileName!: string;

  @ApiProperty({ enum: Object.keys(DOCUMENT_CONTENT_TYPES), example: 'application/pdf' })
  @IsIn(Object.keys(DOCUMENT_CONTENT_TYPES))
  readonly contentType!: DocumentContentType;
}

/** Where the browser posts the file: a form S3 accepts for 5 minutes (NFR-13). */
export class DocumentUploadDto {
  @ApiProperty({ example: 'uploads/2f1c0f8e-4a52-4d0e-9b8a-1c5f5f1a2b3c' })
  readonly uploadKey!: string;

  @ApiProperty({ format: 'uri' })
  readonly url!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    description: 'Form fields to post with the file, before it.',
  })
  readonly fields!: Record<string, string>;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt!: string;
}

export class CreateDocumentDto {
  @ApiProperty({ pattern: '^uploads/[0-9a-f-]{36}$' })
  @Matches(/^uploads\/[0-9a-f-]{36}$/)
  readonly uploadKey!: string;

  @ApiProperty({ enum: DocumentType, enumName: 'DocumentType' })
  @IsIn(Object.values(DocumentType))
  readonly type!: DocumentType;

  @ApiProperty({ maxLength: 200 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  @Matches(FILE_NAME)
  readonly fileName!: string;
}

export class EmployeeDocumentDto {
  @ApiProperty({ format: 'uuid' })
  readonly id!: string;

  @ApiProperty({ format: 'uuid' })
  readonly employeeId!: string;

  @ApiProperty({ enum: DocumentType, enumName: 'DocumentType' })
  readonly type!: DocumentType;

  @ApiProperty()
  readonly fileName!: string;

  @ApiProperty()
  readonly contentType!: string;

  @ApiProperty()
  readonly sizeBytes!: number;

  @ApiProperty({ format: 'date-time' })
  readonly createdAt!: string;
}

export class DownloadLinkDto {
  @ApiProperty({ format: 'uri' })
  readonly url!: string;

  @ApiProperty({ format: 'date-time' })
  readonly expiresAt!: string;
}
