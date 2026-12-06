// @nestjs/jwt 12 is ESM-only and not in jest's transformIgnorePatterns → minimal CJS stand-in backed by jsonwebtoken
jest.mock('@nestjs/jwt', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const jwt = require('jsonwebtoken');
  class JwtService {
    signAsync(payload: object, o: { secret: string; expiresIn: number }) {
      return Promise.resolve(jwt.sign(payload, o.secret, { expiresIn: o.expiresIn }));
    }
    verifyAsync(token: string, o: { secret: string }) {
      return Promise.resolve().then(() => jwt.verify(token, o.secret));
    }
  }
  return { JwtService };
});
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { clock } from '../common/clock';
import { createFakePrisma } from '../common/testing/fake-prisma';
import { contractStubs } from '../common/testing/stubs';
import { JwtAuthGuard } from '../common/jwt-auth.guard';
import { UsersService } from '../users/users.service';
import { AuthService } from './auth.service';

/* eslint-disable @typescript-eslint/no-explicit-any */
function setup() {
  process.env.JWT_SECRET = 'test-secret';
  clock.now = () => new Date();
  const prisma = createFakePrisma();
  const stubs = contractStubs();
  const jwt = new (JwtService as any)({}) as JwtService;
  const users = new UsersService(prisma as any, stubs.gamification as any, stubs.notifications as any);
  return { prisma, jwt, auth: new AuthService(prisma as any, jwt, users) };
}

const httpCtx = (headers: Record<string, string>, isPublic = false) => {
  const req: any = { headers };
  const reflector = { getAllAndOverride: () => isPublic } as unknown as Reflector;
  const ctx: any = { getType: () => 'http', getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => req }) };
  return { req, reflector, ctx };
};

describe('AuthService', () => {
  it('register creates user + settings + stats and returns working tokens', async () => {
    const { prisma, jwt, auth } = setup();
    const res = await auth.register({ email: 'Jan@Example.com', password: 'secret123', username: 'jan', timezone: 'Europe/London' });
    expect(res.user.profile.username).toBe('jan');
    expect(res.user.settings.timezone).toBe('Europe/London');
    expect(await prisma.userStats.count({})).toBe(1);
    expect((await prisma.user.findFirst({})).email).toBe('jan@example.com');

    const { req, reflector, ctx } = httpCtx({ authorization: `Bearer ${res.accessToken}` });
    await expect(new JwtAuthGuard(reflector, jwt).canActivate(ctx)).resolves.toBe(true);
    expect(req.user.userId).toBe(res.user.profile.id);
  });

  it('rejects duplicate email / username and wrong password', async () => {
    const { auth } = setup();
    await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala' });
    await expect(auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ola' })).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
    await expect(auth.register({ email: 'c@b.pl', password: 'secret123', username: 'ala' })).rejects.toMatchObject({ code: 'USERNAME_TAKEN' });
    await expect(auth.login({ email: 'a@b.pl', password: 'nope-nope' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(auth.login({ email: 'A@b.pl', password: 'secret123' })).resolves.toHaveProperty('accessToken');
  });

  it('refresh rotates tokens; reuse of an old token revokes all sessions; logout revokes', async () => {
    const { prisma, auth } = setup();
    const first = await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala' });
    const second = await auth.refresh(first.refreshToken);
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await expect(auth.refresh(first.refreshToken)).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
    // reuse detection revoked the fresh token too
    await expect(auth.refresh(second.refreshToken)).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
    expect(await prisma.refreshToken.count({ where: { revokedAt: null } })).toBe(0);

    const s = await auth.login({ email: 'a@b.pl', password: 'secret123' });
    await auth.logout(s.user.profile.id, s.refreshToken);
    await expect(auth.refresh(s.refreshToken)).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
  });

  it('guard: rejects missing/invalid tokens, allows @Public()', async () => {
    const { jwt } = setup();
    const a = httpCtx({});
    await expect(new JwtAuthGuard(a.reflector, jwt).canActivate(a.ctx)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    const b = httpCtx({ authorization: 'Bearer garbage' });
    await expect(new JwtAuthGuard(b.reflector, jwt).canActivate(b.ctx)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    const c = httpCtx({}, true);
    await expect(new JwtAuthGuard(c.reflector, jwt).canActivate(c.ctx)).resolves.toBe(true);
  });
});
