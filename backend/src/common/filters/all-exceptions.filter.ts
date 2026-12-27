import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';

export interface ApiErrorResponse {
  success: false;
  message: string;
  errors: Record<string, string[]> | null;
}

function pgCode(exception: unknown): string | undefined {
  // Drizzle wraps driver errors in `cause`.
  const candidates = [exception, (exception as { cause?: unknown })?.cause];
  for (const candidate of candidates) {
    const code = (candidate as { code?: unknown } | null)?.code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return code;
  }
  return undefined;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let errors: Record<string, string[]> | null = null;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (
        typeof exceptionResponse === 'object' &&
        exceptionResponse !== null
      ) {
        const resObj = exceptionResponse as Record<string, unknown>;
        if (typeof resObj.message === 'string') {
          message = resObj.message;
        } else if (Array.isArray(resObj.message)) {
          message = 'Validation failed';
        }
        if (
          typeof resObj.errors === 'object' &&
          resObj.errors !== null &&
          !Array.isArray(resObj.errors)
        ) {
          errors = resObj.errors as Record<string, string[]>;
        }
      }

      if (status >= 500) {
        this.logger.error(
          `HTTP ${status} error: ${exception.message}`,
          exception.stack,
        );
        if (status === 500) {
          message = 'Internal server error';
          errors = null;
        }
      }
    } else if (pgCode(exception)) {
      // Database constraint races that slipped past explicit checks.
      const code = pgCode(exception);
      if (code === '23505' || code === '23503' || code === '23P01') {
        status = HttpStatus.CONFLICT;
        message = 'The request conflicts with the current state of the data.';
      } else if (code === '22P02' || code === '22003' || code === '22007') {
        status = HttpStatus.BAD_REQUEST;
        message = 'The request contains an invalid value.';
      } else {
        this.logger.error(
          `Database error ${code}: ${(exception as Error).message}`,
        );
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        `Unhandled exception: ${exception.message}`,
        exception.stack,
      );
    } else {
      this.logger.error('Unhandled unknown exception');
    }

    const body: ApiErrorResponse = {
      success: false,
      message,
      errors,
    };

    response.status(status).json(body);
  }
}
