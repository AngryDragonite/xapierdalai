import { HttpException } from '@nestjs/common';
import type { ApiErrorDto } from '../shared';

/** HttpException carrying a stable machine `code` (ApiErrorDto). Use the helpers below. */
export class AppException extends HttpException {
  constructor(
    statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super({ statusCode, code, message } satisfies ApiErrorDto, statusCode);
  }
}

export const badRequest = (code: string, message: string) => new AppException(400, code, message);
export const unauthorized = (code: string, message: string) => new AppException(401, code, message);
export const forbidden = (code: string, message: string) => new AppException(403, code, message);
export const notFound = (code: string, message: string) => new AppException(404, code, message);
export const conflict = (code: string, message: string) => new AppException(409, code, message);
