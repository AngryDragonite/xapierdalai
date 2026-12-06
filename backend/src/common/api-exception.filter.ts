import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { ApiErrorDto } from '../shared';
import { isPrismaError } from './prisma-errors';

const STATUS_CODES: Record<number, string> = {
  400: 'VALIDATION_FAILED',
  401: 'UNAUTHORIZED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'VALIDATION_FAILED',
  429: 'RATE_LIMITED',
};

/** Pure mapping of any thrown value to ApiErrorDto (exported for tests). */
export function toApiError(exception: unknown): ApiErrorDto {
  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    const body = exception.getResponse();
    let code = STATUS_CODES[statusCode] ?? (statusCode >= 500 ? 'INTERNAL_ERROR' : 'ERROR');
    let message = exception.message;
    if (typeof body === 'object' && body !== null) {
      const b = body as { code?: unknown; message?: unknown };
      if (typeof b.code === 'string') code = b.code;
      if (Array.isArray(b.message)) message = b.message.join('; ');
      else if (typeof b.message === 'string') message = b.message;
    } else if (typeof body === 'string') {
      message = body;
    }
    return { statusCode, code, message };
  }
  if (isPrismaError(exception, 'P2002')) {
    return { statusCode: HttpStatus.CONFLICT, code: 'CONFLICT', message: 'Unique constraint violated' };
  }
  if (isPrismaError(exception, 'P2025')) {
    return { statusCode: HttpStatus.NOT_FOUND, code: 'NOT_FOUND', message: 'Record not found' };
  }
  return { statusCode: HttpStatus.INTERNAL_SERVER_ERROR, code: 'INTERNAL_ERROR', message: 'Internal server error' };
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const dto = toApiError(exception);
    if (dto.statusCode >= 500) this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    if (host.getType() !== 'http') return;
    const res = host.switchToHttp().getResponse<{ status(code: number): { json(body: unknown): void } }>();
    res.status(dto.statusCode).json(dto);
  }
}
