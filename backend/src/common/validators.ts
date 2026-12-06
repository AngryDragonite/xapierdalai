import { registerDecorator, ValidationOptions } from 'class-validator';
import { isValidDateKey, isValidTimeZone } from './time';

/** IANA timezone name, e.g. Europe/Warsaw */
export function IsIanaTimeZone(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isIanaTimeZone',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must be a valid IANA timezone`, ...options },
      validator: { validate: (v: unknown) => isValidTimeZone(v) },
    });
}

/** Calendar date YYYY-MM-DD */
export function IsDateKey(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isDateKey',
      target: object.constructor,
      propertyName,
      options: { message: `${propertyName} must be a date YYYY-MM-DD`, ...options },
      validator: { validate: (v: unknown) => isValidDateKey(v) },
    });
}

/** Android package name, e.g. com.instagram.android */
export const PACKAGE_NAME_RE = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/;
