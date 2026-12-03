import { Type, applyDecorators } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiDefaultResponse,
  ApiExtraModels,
  ApiOkResponse,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  ErrorResponseDto,
  PaginationDto,
  ResponseMetaDto,
} from '@api/common/http/response-envelope';

function buildEnvelopeSchema(model: Type, isList: boolean) {
  return {
    type: 'object',
    required: ['data', 'meta'],
    properties: {
      data: isList
        ? { type: 'array', items: { $ref: getSchemaPath(model) } }
        : { $ref: getSchemaPath(model) },
      meta: { $ref: getSchemaPath(ResponseMetaDto) },
    },
  };
}

const errorResponse = ApiDefaultResponse({
  description: 'Error',
  schema: { $ref: getSchemaPath(ErrorResponseDto) },
});

/** 200 with { data: <model>, meta }. */
export function ApiOkEnvelope(model: Type): MethodDecorator {
  return applyDecorators(
    ApiExtraModels(model, ResponseMetaDto, PaginationDto, ErrorResponseDto),
    ApiOkResponse({ schema: buildEnvelopeSchema(model, false) }),
    errorResponse,
  );
}

/** 201 with { data: <model>, meta }. */
export function ApiCreatedEnvelope(model: Type): MethodDecorator {
  return applyDecorators(
    ApiExtraModels(model, ResponseMetaDto, PaginationDto, ErrorResponseDto),
    ApiCreatedResponse({ schema: buildEnvelopeSchema(model, false) }),
    errorResponse,
  );
}

/** 200 with { data: <model>[], meta: { pagination } }. */
export function ApiPagedEnvelope(model: Type): MethodDecorator {
  return applyDecorators(
    ApiExtraModels(model, ResponseMetaDto, PaginationDto, ErrorResponseDto),
    ApiOkResponse({ schema: buildEnvelopeSchema(model, true) }),
    errorResponse,
  );
}
