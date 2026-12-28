import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsObject, IsString, Matches, MaxLength } from 'class-validator';
import { ListQueryDto } from '@api/common/http/paged';
import { ContractTemplateKind } from '@api/generated/prisma/enums';
import { SignedCopyDownloadLinkDto } from './contract.dto';

export const TEMPLATE_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const TEMPLATE_MAX_BYTES = 5 * 1024 * 1024;

const TEMPLATE_FILE_NAME = /^[^\\/\p{Cc}]+\.docx$/iu;

export class ListContractTemplatesQueryDto extends ListQueryDto {}

export class CreateTemplateUploadDto {
  @ApiProperty({ maxLength: 200, example: 'probation.template.docx' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(200)
  @Matches(TEMPLATE_FILE_NAME)
  readonly fileName!: string;
}

export class ReplaceTemplateDto extends CreateTemplateUploadDto {
  @ApiProperty({ pattern: '^uploads/[0-9a-f-]{36}$' })
  @Matches(/^uploads\/[0-9a-f-]{36}$/)
  readonly uploadKey!: string;

  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'The content of the `.map.json` file, made together with the Word file.',
  })
  @IsObject()
  readonly tagMap!: object;
}

export class ContractTemplateFileDto {
  @ApiProperty({ example: 'probation.template.docx' })
  readonly fileName!: string;

  @ApiProperty({ format: 'date-time' })
  readonly uploadedAt!: string;
}

export class ContractTemplateDto {
  @ApiProperty({ enum: ContractTemplateKind, enumName: 'ContractTemplateKind' })
  readonly kind!: ContractTemplateKind;

  @ApiProperty({
    type: ContractTemplateFileDto,
    nullable: true,
    description: 'Null: no template yet.',
  })
  readonly file!: ContractTemplateFileDto | null;
}

export class TemplateDownloadDto extends SignedCopyDownloadLinkDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    description: 'The content of the `.map.json` file; the link is only for the Word file.',
  })
  readonly tagMap!: unknown;
}
