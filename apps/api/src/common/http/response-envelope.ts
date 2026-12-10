import { ApiProperty } from '@nestjs/swagger';

export interface SuccessResponse<T> {
  readonly data: T;
  readonly meta: ResponseMetaDto;
}

export class ValidationErrorDetailDto {
  @ApiProperty({ example: 'startDate' })
  readonly field!: string;

  @ApiProperty({ example: 'isDateString' })
  readonly code!: string;
}

export class ErrorBodyDto {
  @ApiProperty({ example: 'VALIDATION_FAILED' })
  readonly code!: string;

  @ApiProperty({ description: 'English, for developers; never shown to users.' })
  readonly message!: string;

  @ApiProperty({ type: [ValidationErrorDetailDto] })
  readonly details!: ValidationErrorDetailDto[];
}

export class PaginationDto {
  @ApiProperty()
  readonly page!: number;

  @ApiProperty()
  readonly pageSize!: number;

  @ApiProperty()
  readonly total!: number;
}

export class ResponseMetaDto {
  @ApiProperty({ nullable: true, type: String })
  readonly requestId!: string | null;

  @ApiProperty({ type: PaginationDto, required: false })
  readonly pagination?: PaginationDto;
}

export class ErrorResponseDto {
  @ApiProperty({ type: ErrorBodyDto })
  readonly error!: ErrorBodyDto;

  @ApiProperty({ type: ResponseMetaDto })
  readonly meta!: ResponseMetaDto;
}
