import { ValidationError, ValidationPipe } from '@nestjs/common';
import { badRequest } from './errors';

function flatten(errors: ValidationError[], prefix = ''): string[] {
  const out: string[] = [];
  for (const e of errors) {
    const path = prefix ? `${prefix}.${e.property}` : e.property;
    if (e.constraints) out.push(...Object.values(e.constraints).map((m) => (m.startsWith(e.property) ? `${prefix ? prefix + '.' : ''}${m}` : `${path}: ${m}`)));
    if (e.children?.length) out.push(...flatten(e.children, path));
  }
  return out;
}

export const VALIDATION_PIPE_OPTIONS = {
  whitelist: true,
  transform: true,
  forbidUnknownValues: false,
  exceptionFactory: (errors: ValidationError[]) => badRequest('VALIDATION_FAILED', flatten(errors).join('; ') || 'Validation failed'),
};

export const createValidationPipe = () => new ValidationPipe(VALIDATION_PIPE_OPTIONS);
