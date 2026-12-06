import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';

/** All routes require JWT by default (global guard in AuthModule). Mark open routes with @Public(). */
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export interface AuthUser {
  userId: string;
}

/** Usage: `@CurrentUser() user: AuthUser` */
export const CurrentUser = createParamDecorator((_data: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user as AuthUser;
});
