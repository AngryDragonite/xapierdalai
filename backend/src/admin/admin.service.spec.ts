/* Admin module: guard, week helper and moderation resolution (fake Prisma, stubbed collaborators). */
import { HttpException } from '@nestjs/common';
import { createFakePrisma } from '../common/testing/fake-prisma';
import type { PrismaService } from '../common/prisma.service';
import { AdminGuard } from './admin.guard';
import { AdminService, currentWeekStart, temporaryPassword } from './admin.service';

const ctxFor = (userId?: string) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user: userId ? { userId } : undefined }) }) }) as never;

describe('AdminGuard', () => {
  it('lets only active admins through', async () => {
    const prisma = createFakePrisma();
    const admin = await prisma.user.create({ data: { email: 'a@x.pl', username: 'admin', passwordHash: 'x', role: 'ADMIN' } });
    const user = await prisma.user.create({ data: { email: 'u@x.pl', username: 'user', passwordHash: 'x' } });
    const banned = await prisma.user.create({ data: { email: 'b@x.pl', username: 'banned', passwordHash: 'x', role: 'ADMIN', bannedAt: new Date() } });
    const guard = new AdminGuard(prisma as unknown as PrismaService);
    await expect(guard.canActivate(ctxFor(admin.id))).resolves.toBe(true);
    await expect(guard.canActivate(ctxFor(user.id))).rejects.toBeInstanceOf(HttpException);
    await expect(guard.canActivate(ctxFor(banned.id))).rejects.toBeInstanceOf(HttpException);
    await expect(guard.canActivate(ctxFor())).rejects.toBeInstanceOf(HttpException);
  });
});

describe('helpers', () => {
  it('currentWeekStart returns the local Monday', () => {
    // Sunday 23:30 UTC = Monday 00:30 in Warsaw → that Monday
    expect(currentWeekStart(new Date('2026-12-06T23:30:00Z'), 'Europe/Warsaw')).toBe('2026-12-07');
    expect(currentWeekStart(new Date('2026-12-06T12:00:00Z'), 'Europe/Warsaw')).toBe('2026-11-30');
    expect(currentWeekStart(new Date('2026-12-02T12:00:00Z'), 'Europe/Warsaw')).toBe('2026-11-30');
  });

  it('temporaryPassword is long and unambiguous', () => {
    const p = temporaryPassword();
    expect(p).toHaveLength(14);
    expect(p).not.toMatch(/[0O1lI]/);
  });
});

describe('AdminService.resolveReport', () => {
  const setup = async () => {
    const prisma = createFakePrisma();
    const push = { sendToUser: jest.fn().mockResolvedValue(1) };
    const svc = new AdminService(prisma as unknown as PrismaService, {} as never, {} as never, {} as never, push as never, {} as never, {} as never, {} as never);
    const admin = await prisma.user.create({ data: { email: 'a@x.pl', username: 'admin', passwordHash: 'x', role: 'ADMIN' } });
    const author = await prisma.user.create({ data: { email: 'w@x.pl', username: 'wredny', passwordHash: 'x' } });
    const victim = await prisma.user.create({ data: { email: 'v@x.pl', username: 'ofiara', passwordHash: 'x' } });
    const taunt = await prisma.taunt.create({ data: { fromId: author.id, toId: victim.id, text: 'zaczepka', aiGenerated: false, groupId: null } });
    const r1 = await prisma.contentReport.create({ data: { reporterId: victim.id, targetType: 'TAUNT', targetId: taunt.id, reason: 'Obraźliwe', status: 'OPEN', createdAt: new Date() } });
    const r2 = await prisma.contentReport.create({ data: { reporterId: admin.id, targetType: 'TAUNT', targetId: taunt.id, reason: 'Inne', status: 'OPEN', createdAt: new Date() } });
    return { prisma, push, svc, admin, author, taunt, r1, r2 };
  };

  it('REMOVE_CONTENT deletes the taunt, closes every open report of it and writes the audit log', async () => {
    const { prisma, svc, admin, taunt, r1, r2 } = await setup();
    const dto = await svc.resolveReport(admin.id, r1.id, { action: 'REMOVE_CONTENT' });
    expect(dto.status).toBe('ACTIONED');
    expect(await prisma.taunt.findUnique({ where: { id: taunt.id } })).toBeNull();
    expect((await prisma.contentReport.findUnique({ where: { id: r2.id } }))?.status).toBe('ACTIONED');
    expect(await prisma.adminAuditLog.count({ where: { action: 'REPORT_REMOVE_CONTENT' } })).toBe(1);
  });

  it('WARN_USER pushes the warning to the author', async () => {
    const { push, svc, admin, author, r1 } = await setup();
    await svc.resolveReport(admin.id, r1.id, { action: 'WARN_USER', note: 'Spokojnie.' });
    expect(push.sendToUser).toHaveBeenCalledWith(author.id, expect.any(String), 'Spokojnie.', { type: 'MODERATION_WARNING' });
  });

  it('DISMISS keeps the content', async () => {
    const { prisma, svc, admin, taunt, r1 } = await setup();
    const dto = await svc.resolveReport(admin.id, r1.id, { action: 'DISMISS' });
    expect(dto.status).toBe('DISMISSED');
    expect(await prisma.taunt.findUnique({ where: { id: taunt.id } })).not.toBeNull();
  });
});
