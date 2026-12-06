import { HttpException, HttpStatus } from '@nestjs/common';

/** Throws an error shaped like ApiErrorDto {statusCode, code, message}. */
export function apiError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ statusCode: status, code, message }, status);
}

export const notFound = (code: string, message: string) => apiError(HttpStatus.NOT_FOUND, code, message);
export const badRequest = (message: string, code = 'VALIDATION_FAILED') => apiError(HttpStatus.BAD_REQUEST, code, message);
export const forbidden = (message: string, code = 'FORBIDDEN') => apiError(HttpStatus.FORBIDDEN, code, message);
export const conflict = (message: string, code = 'CONFLICT') => apiError(HttpStatus.CONFLICT, code, message);
export const rateLimited = (message: string) => apiError(HttpStatus.TOO_MANY_REQUESTS, 'RATE_LIMITED', message);
