import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';
import { ValidationErrorDetailDto } from './response-envelope';

/** Raised by the global ValidationPipe; the exception filter turns it into VALIDATION_FAILED. */
export class RequestValidationException extends BadRequestException {
  constructor(readonly details: readonly ValidationErrorDetailDto[]) {
    super('The request is not valid');
  }
}

function flatten(
  errors: readonly ValidationError[],
  parent: string | null,
): ValidationErrorDetailDto[] {
  return errors.flatMap((error) => {
    const field = parent === null ? error.property : `${parent}.${error.property}`;
    const own = Object.keys(error.constraints ?? {}).map((code) => ({ field, code }));
    return [...own, ...flatten(error.children ?? [], field)];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new RequestValidationException(flatten(errors, null)),
  });
}
