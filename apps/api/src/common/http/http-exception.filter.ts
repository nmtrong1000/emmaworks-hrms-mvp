import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus } from '@nestjs/common';
import { Response } from 'express';
import { JsonLogger } from '@api/common/logging/json-logger';
import { getCurrentRequestId } from '@api/common/logging/request-context';
import { CommonErrorCode } from './error-code';
import { ErrorResponseDto, ValidationErrorDetailDto } from './response-envelope';
import { RequestValidationException } from './validation';

const CODE_BY_STATUS: Readonly<Partial<Record<number, CommonErrorCode>>> = {
  [HttpStatus.BAD_REQUEST]: CommonErrorCode.VALIDATION_FAILED,
  [HttpStatus.UNAUTHORIZED]: CommonErrorCode.UNAUTHENTICATED,
  [HttpStatus.FORBIDDEN]: CommonErrorCode.FORBIDDEN,
  [HttpStatus.NOT_FOUND]: CommonErrorCode.NOT_FOUND,
  [HttpStatus.CONFLICT]: CommonErrorCode.CONFLICT,
};

/** Business exceptions carry their own code: `throw new BusinessException('LEAVE_X', '...')`. */
export class BusinessException extends HttpException {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message, HttpStatus.UNPROCESSABLE_ENTITY);
  }
}

/** Turns every exception into the { error, meta } envelope. Only unexpected errors are logged as errors. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: JsonLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { status, code, message, details } = this.describe(exception);

    if (status >= 500) {
      this.logger.writeLogEntry('error', {
        module: 'http',
        event: 'request.failed',
        message: 'Unexpected error while handling a request',
        error: exception,
      });
    }

    const body: ErrorResponseDto = {
      error: { code, message, details: [...details] },
      meta: { requestId: getCurrentRequestId() },
    };
    response.status(status).json(body);
  }

  private describe(exception: unknown): {
    status: number;
    code: string;
    message: string;
    details: readonly ValidationErrorDetailDto[];
  } {
    if (exception instanceof RequestValidationException) {
      return {
        status: HttpStatus.BAD_REQUEST,
        code: CommonErrorCode.VALIDATION_FAILED,
        message: exception.message,
        details: exception.details,
      };
    }
    if (exception instanceof BusinessException) {
      return {
        status: exception.getStatus(),
        code: exception.code,
        message: exception.message,
        details: [],
      };
    }
    if (exception instanceof HttpException && exception.getStatus() < 500) {
      const status = exception.getStatus();
      return {
        status,
        code: CODE_BY_STATUS[status] ?? CommonErrorCode.VALIDATION_FAILED,
        message: exception.message,
        details: [],
      };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      code: CommonErrorCode.INTERNAL_ERROR,
      message: 'Internal error',
      details: [],
    };
  }
}
