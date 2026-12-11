import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { clock } from '../common/clock';
import { setupGoals } from '../goals/goals.test-setup';
import { UsersService } from './users.service';
import { UpdateSettingsBody } from './users.dto';

/* eslint-disable @typescript-eslint/no-explicit-any */
async function setup() {
  const ctx = await setupGoals();
  clock.now = () => new Date('2026-12-04T10:00:00Z');
  const users = new UsersService(ctx.prisma as any, ctx.stubs.gamification as any, ctx.stubs.notifications as any);
  return { ...ctx, users };
}

describe('UsersService', () => {
  it('DTO validation: roastLevel 1..5, minutes 0..1440, IANA timezone', async () => {
    const errs = async (o: object) => (await validate(plainToInstance(UpdateSettingsBody, o))).map((e) => e.property);
    expect(await errs({ roastLevel: 6 })).toEqual(['roastLevel']);
    expect(await errs({ notificationWindowStart: 1500 })).toEqual(['notificationWindowStart']);
    expect(await errs({ timezone: 'Nowhere/City' })).toEqual(['timezone']);
    expect(await errs({ quietHours: [{ startMinute: 1380, endMinute: 2000 }] })).toEqual(['quietHours']);
    expect(await errs({ roastLevel: 3, timezone: 'Europe/Warsaw', quietHours: [{ startMinute: 1380, endMinute: 420 }] })).toEqual([]);
  });

  it('minors (16–17) cannot go above roast level 2, adults can', async () => {
    const { users, userId, prisma } = await setup();
    await prisma.user.update({ where: { id: userId }, data: { declaredAge: 17, declaredAgeAt: new Date('2026-12-01T00:00:00Z'), gender: 'FEMALE' } });
    await expect(users.updateSettings(userId, { roastLevel: 3 })).rejects.toMatchObject({ code: 'ROAST_LEVEL_MINOR' });
    const me = await users.updateSettings(userId, { roastLevel: 2 });
    expect(me.profile).toMatchObject({ isMinor: true, gender: 'FEMALE' });
    await prisma.user.update({ where: { id: userId }, data: { declaredAge: 18 } });
    expect((await users.updateSettings(userId, { roastLevel: 5 })).settings.roastLevel).toBe(5);
  });

  it('cross-field rules: window start < end, only FIXED roast mode', async () => {
    const { users, userId } = await setup();
    await expect(users.updateSettings(userId, { notificationWindowStart: 1300 })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    await expect(users.updateSettings(userId, { roastMode: 'CHAOS' })).rejects.toMatchObject({ code: 'VALIDATION_FAILED' });
    const me = await users.updateSettings(userId, { roastLevel: 4, personality: 'GRANDMA' });
    expect(me.settings).toMatchObject({ roastLevel: 4, personality: 'GRANDMA' });
  });

  it('tracking consent: records the decision time; withdrawal marks limit cycles incomplete', async () => {
    const { users, goals, prisma, userId } = await setup();
    await users.updateSettings(userId, { trackingConsent: true });
    expect((await prisma.userSettings.findUnique({ where: { userId } })).trackingConsentAt).toEqual(new Date('2026-12-04T10:00:00Z'));
    const g = await goals.create(userId, { title: 'Mniej IG', type: 'SCREEN_TIME_LIMIT', targetValue: 30, limitedPackages: ['com.instagram.android'] });
    await prisma.goalCycle.updateMany({ where: { goalId: g.id }, data: { dataComplete: true } });
    clock.now = () => new Date('2026-12-04T11:00:00Z');
    const me = await users.updateSettings(userId, { trackingConsent: false });
    expect(me.settings.trackingConsent).toBe(false);
    expect((await prisma.userSettings.findUnique({ where: { userId } })).trackingConsentAt).toEqual(new Date('2026-12-04T11:00:00Z'));
    expect((await prisma.goalCycle.findFirst({ where: { goalId: g.id } })).dataComplete).toBe(false);
  });

  it('device tokens are delegated to NotificationsService', async () => {
    const { users, stubs, userId } = await setup();
    await users.registerDeviceToken(userId, 'tok', 'android');
    expect(stubs.notifications.registerDeviceToken).toHaveBeenCalledWith(userId, 'tok', 'android');
  });

  it('deleteAccount removes the user and social rows; group ownership passes to the next member', async () => {
    const { users, prisma, userId } = await setup();
    const other = await prisma.user.create({ data: { email: 'o@b.c', username: 'other', passwordHash: 'x' } });
    const g = await prisma.group.create({ data: { name: 'G', inviteCode: 'abc', ownerId: userId } });
    const solo = await prisma.group.create({ data: { name: 'Solo', inviteCode: 'def', ownerId: userId } });
    await prisma.groupMember.create({ data: { groupId: g.id, userId, role: 'OWNER', joinedAt: new Date(1), leftAt: null } });
    await prisma.groupMember.create({ data: { groupId: g.id, userId: other.id, joinedAt: new Date(2), leftAt: null } });
    await prisma.groupMember.create({ data: { groupId: solo.id, userId, role: 'OWNER', joinedAt: new Date(1), leftAt: null } });
    await prisma.friendship.create({ data: { requesterId: other.id, addresseeId: userId } });
    await prisma.taunt.create({ data: { fromId: other.id, toId: userId, text: 'Halo?' } });
    await prisma.activityEvent.create({ data: { actorId: userId, type: 'TASK_DONE', payload: {} } });
    await prisma.weeklyReport.create({ data: { groupId: g.id, status: 'PUBLISHED' } });

    await users.deleteAccount(userId);

    expect(await prisma.user.findUnique({ where: { id: userId } })).toBeNull();
    expect((await prisma.group.findUnique({ where: { id: g.id } })).ownerId).toBe(other.id);
    expect(await prisma.group.findUnique({ where: { id: solo.id } })).toBeNull();
    expect(await prisma.friendship.count({})).toBe(0);
    expect(await prisma.taunt.count({})).toBe(0);
    expect(await prisma.activityEvent.count({})).toBe(0);
    expect(await prisma.groupMember.count({ where: { userId } })).toBe(0);
    expect(await prisma.weeklyReport.count({})).toBe(1); // group reports survive – TODO(spec §21) scrubbing
  });

  it('export omits the password hash', async () => {
    const { users, userId } = await setup();
    const data = await users.exportData(userId);
    expect(JSON.stringify(data)).not.toContain('passwordHash');
  });
});
