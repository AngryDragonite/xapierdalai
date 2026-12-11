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
import { PasswordResetService } from './password-reset.service';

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
    const res = await auth.register({ email: 'Jan@Example.com', password: 'secret123', username: 'jan', age: 30, gender: 'MALE' as const, timezone: 'Europe/London' });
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
    await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala', age: 30, gender: 'MALE' as const });
    await expect(auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ola', age: 30, gender: 'MALE' as const })).rejects.toMatchObject({ code: 'EMAIL_TAKEN' });
    await expect(auth.register({ email: 'c@b.pl', password: 'secret123', username: 'ala', age: 30, gender: 'MALE' as const })).rejects.toMatchObject({ code: 'USERNAME_TAKEN' });
    await expect(auth.login({ email: 'a@b.pl', password: 'nope-nope' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(auth.login({ email: 'A@b.pl', password: 'secret123' })).resolves.toHaveProperty('accessToken');
  });

  it('refresh rotates tokens; reuse of an old token revokes all sessions; logout revokes', async () => {
    const { prisma, auth } = setup();
    const first = await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala', age: 30, gender: 'MALE' as const });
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

  it('age: refuses under 16, marks 16–17 as minor, adults and old accounts are not minors', async () => {
    const { auth, prisma } = setup();
    await expect(auth.register({ email: 'k@b.pl', password: 'secret123', username: 'kid', age: 15, gender: 'MALE' as const })).rejects.toMatchObject({ code: 'AGE_TOO_LOW' });
    expect(await prisma.user.count({})).toBe(0);
    const teen = await auth.register({ email: 't@b.pl', password: 'secret123', username: 'teen', age: 17, gender: 'MALE' as const });
    expect(teen.user.profile).toMatchObject({ age: 17, isMinor: true });
    const adult = await auth.register({ email: 'd@b.pl', password: 'secret123', username: 'dorosly', age: 18, gender: 'MALE' as const });
    expect(adult.user.profile).toMatchObject({ age: 18, isMinor: false });
    // account from before age was asked
    await prisma.user.update({ where: { id: adult.user.profile.id }, data: { declaredAge: null, declaredAgeAt: null } });
    const old = await auth.login({ email: 'd@b.pl', password: 'secret123' });
    expect(old.user.profile).toMatchObject({ age: null, isMinor: false });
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

describe('PasswordResetService', () => {
  function setupReset() {
    const base = setup();
    const sent: { to: string; text: string }[] = [];
    const mail = { send: jest.fn(async (m: { to: string; text: string }) => (sent.push(m), true)) };
    const reset = new PasswordResetService(base.prisma as any, mail as any, base.auth);
    const lastCode = () => /Twój kod: (\d{6})/.exec(sent[sent.length - 1].text)?.[1] as string;
    /** waits until the fire-and-forget mail of request() has gone out (or a short timeout for the 'no mail' cases) */
    const flush = async (expected = sent.length + 1) => {
      for (let i = 0; i < 100 && sent.length < expected; i++) await new Promise((r) => setTimeout(r, 10));
    };
    return { ...base, reset, sent, lastCode, flush };
  }

  it('sends a code, changes the password, revokes old sessions and signs in', async () => {
    const { auth, reset, sent, lastCode, flush } = setupReset();
    const s = await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala', age: 30, gender: 'MALE' as const });
    await reset.request(' A@B.pl ');
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('a@b.pl');
    const res = await reset.confirm({ email: 'a@b.pl', code: lastCode(), newPassword: 'nowehaslo1' });
    expect(res).toHaveProperty('accessToken');
    await expect(auth.login({ email: 'a@b.pl', password: 'secret123' })).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    await expect(auth.login({ email: 'a@b.pl', password: 'nowehaslo1' })).resolves.toHaveProperty('accessToken');
    await expect(auth.refresh(s.refreshToken)).rejects.toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
  });

  it('unknown e-mail: no mail, no error; code is single use and dies after 5 wrong tries', async () => {
    const { auth, reset, sent, lastCode, flush } = setupReset();
    await reset.request('nikt@b.pl');
    await flush(1);
    expect(sent).toHaveLength(0);

    await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala', age: 30, gender: 'MALE' as const });
    await reset.request('a@b.pl');
    await flush();
    const code = lastCode();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      await expect(reset.confirm({ email: 'a@b.pl', code: wrong, newPassword: 'nowehaslo1' })).rejects.toMatchObject({ code: 'RESET_CODE_INVALID' });
    }
    await expect(reset.confirm({ email: 'a@b.pl', code, newPassword: 'nowehaslo1' })).rejects.toMatchObject({ code: 'RESET_CODE_INVALID' });

    await reset.request('a@b.pl');
    await flush();
    const fresh = lastCode();
    await reset.confirm({ email: 'a@b.pl', code: fresh, newPassword: 'nowehaslo1' });
    await expect(reset.confirm({ email: 'a@b.pl', code: fresh, newPassword: 'innehaslo1' })).rejects.toMatchObject({ code: 'RESET_CODE_INVALID' });
  });

  it('a new code invalidates the previous one; at most 3 codes per hour', async () => {
    const { auth, reset, sent, lastCode, flush } = setupReset();
    await auth.register({ email: 'a@b.pl', password: 'secret123', username: 'ala', age: 30, gender: 'MALE' as const });
    await reset.request('a@b.pl');
    await flush();
    const first = lastCode();
    await reset.request('a@b.pl');
    await flush();
    const second = lastCode();
    if (first !== second) {
      await expect(reset.confirm({ email: 'a@b.pl', code: first, newPassword: 'nowehaslo1' })).rejects.toMatchObject({ code: 'RESET_CODE_INVALID' });
    }
    await reset.request('a@b.pl');
    await flush();
    await reset.request('a@b.pl'); // 4th within the hour – ignored
    await flush(4);
    expect(sent).toHaveLength(3);
    // admin-triggered mail ignores the hourly limit
    const user = await (reset as any).prisma.user.findFirst({});
    await expect(reset.sendForUser(user.id)).resolves.toBe('a@b.pl');
    expect(sent).toHaveLength(4);
  });
});
