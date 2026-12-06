import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { toApiError } from './api-exception.filter';
import { conflict } from './errors';

describe('toApiError', () => {
  it('keeps AppException codes', () => {
    expect(toApiError(conflict('GOAL_NOT_ACTIVE', 'x'))).toEqual({ statusCode: 409, code: 'GOAL_NOT_ACTIVE', message: 'x' });
  });
  it('maps plain Nest exceptions', () => {
    expect(toApiError(new BadRequestException(['a', 'b']))).toEqual({ statusCode: 400, code: 'VALIDATION_FAILED', message: 'a; b' });
    expect(toApiError(new NotFoundException()).code).toBe('NOT_FOUND');
  });
  it('maps Prisma P2002 / P2025 and unknown errors', () => {
    const p2002 = new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' });
    const p2025 = new Prisma.PrismaClientKnownRequestError('nf', { code: 'P2025', clientVersion: 'x' });
    expect(toApiError(p2002)).toMatchObject({ statusCode: 409, code: 'CONFLICT' });
    expect(toApiError(p2025)).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
    expect(toApiError(new Error('boom'))).toEqual({ statusCode: 500, code: 'INTERNAL_ERROR', message: 'Internal server error' });
  });
});
