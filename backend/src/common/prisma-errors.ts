import { Prisma } from '@prisma/client';

export function isPrismaError(e: unknown, code: string): boolean {
  if (e instanceof Prisma.PrismaClientKnownRequestError) return e.code === code;
  // tolerate duck-typed errors (e.g. from test fakes / different client instances)
  return typeof e === 'object' && e !== null && (e as { code?: unknown }).code === code && 'clientVersion' in e;
}

export const isUniqueViolation = (e: unknown) => isPrismaError(e, 'P2002');
export const isRecordNotFound = (e: unknown) => isPrismaError(e, 'P2025');
