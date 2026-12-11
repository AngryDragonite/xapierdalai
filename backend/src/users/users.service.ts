import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import type { User, UserSettings } from '@prisma/client';
import { ADULT_AGE, MINOR_MAX_ROAST_LEVEL } from '../shared';
import type { Gender, MeDto, Personality, RoastLevel, RoastMode, ScreenTimeVisibility, UserProfileDto, UserSettingsDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { GamificationService } from '../gamification/gamification.service';
import { NotificationsService } from '../notifications/notifications.service';
import { badRequest, conflict, notFound } from '../common/errors';
import { clock } from '../common/clock';
import { isUniqueViolation } from '../common/prisma-errors';
import { localDateKey, keyToDate } from '../common/time';
import { UpdateProfileBody, UpdateSettingsBody } from './users.dto';
import { validateSettings } from './settings-rules';
import { currentAge, isMinorAge, isMinorUser } from './age';

export function toSettingsDto(s: UserSettings): UserSettingsDto {
  return {
    personality: s.personality as Personality,
    roastLevel: s.roastLevel as RoastLevel,
    roastMode: s.roastMode as RoastMode,
    notificationsEnabled: s.notificationsEnabled,
    dailyNotificationBudget: s.dailyNotificationBudget,
    notificationWindowStart: s.notificationWindowStart,
    notificationWindowEnd: s.notificationWindowEnd,
    quietHours: Array.isArray(s.quietHours) ? (s.quietHours as unknown as UserSettingsDto['quietHours']) : [],
    fakeAntiCheatEnabled: s.fakeAntiCheatEnabled,
    tauntsEnabled: s.tauntsEnabled,
    groupRoastOptIn: s.groupRoastOptIn,
    trackingConsent: s.trackingConsent,
    screenTimeVisibility: s.screenTimeVisibility as ScreenTimeVisibility,
    timezone: s.timezone,
  };
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
  ) {}

  private async loadUser(userId: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw notFound('USER_NOT_FOUND', 'User not found');
    return user;
  }

  /** Settings row is created at registration; recreated defensively if missing. */
  async getSettings(userId: string): Promise<UserSettings> {
    const s = await this.prisma.userSettings.findUnique({ where: { userId } });
    if (s) return s;
    return this.prisma.userSettings.upsert({ where: { userId }, create: { userId }, update: {} });
  }

  async getProfile(userId: string, user?: User): Promise<UserProfileDto> {
    const u = user ?? (await this.loadUser(userId));
    const stats = await this.gamification.getProfileStats(userId);
    const age = currentAge(u.declaredAge, u.declaredAgeAt, clock.now());
    return {
      id: u.id,
      username: u.username,
      avatar: u.avatar,
      level: stats.level,
      xp: stats.xp,
      xpForNextLevel: stats.xpForNextLevel,
      xpIntoLevel: stats.xpIntoLevel,
      rank: stats.rank,
      globalStreak: stats.globalStreak,
      longestGlobalStreak: stats.longestGlobalStreak,
      legendaryPraiseUnlocked: stats.legendaryPraiseUnlocked,
      onboardingCompleted: u.onboardingCompleted,
      createdAt: u.createdAt.toISOString(),
      age,
      isMinor: isMinorAge(age),
      gender: (u.gender as Gender | null) ?? null,
    };
  }

  async getMe(userId: string): Promise<MeDto> {
    const user = await this.loadUser(userId);
    const [profile, settings] = await Promise.all([this.getProfile(userId, user), this.getSettings(userId)]);
    return { profile, settings: toSettingsDto(settings) };
  }

  async updateProfile(userId: string, body: UpdateProfileBody): Promise<MeDto> {
    const user = await this.loadUser(userId);
    if (body.username !== undefined && body.username !== user.username) {
      const taken = await this.prisma.user.findFirst({ where: { username: body.username } });
      if (taken) throw conflict('USERNAME_TAKEN', 'Username is already taken');
    }
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { username: body.username, avatar: body.avatar, onboardingCompleted: body.onboardingCompleted },
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('USERNAME_TAKEN', 'Username is already taken');
      throw e;
    }
    return this.getMe(userId);
  }

  async updateSettings(userId: string, body: UpdateSettingsBody): Promise<MeDto> {
    const user = await this.loadUser(userId);
    const current = await this.getSettings(userId);
    const patch: Partial<UserSettingsDto> = {};
    for (const [k, v] of Object.entries(body)) if (v !== undefined) (patch as Record<string, unknown>)[k] = v;
    if (patch.quietHours) patch.quietHours = patch.quietHours.map((q) => ({ startMinute: q.startMinute, endMinute: q.endMinute }));
    const merged: UserSettingsDto = { ...toSettingsDto(current), ...patch };
    const errors = validateSettings(merged);
    if (errors.length) throw badRequest('VALIDATION_FAILED', errors.join('; '));
    if (patch.roastLevel !== undefined && patch.roastLevel > MINOR_MAX_ROAST_LEVEL && isMinorUser(user, clock.now())) {
      throw badRequest('ROAST_LEVEL_MINOR', `Below ${ADULT_AGE} the highest roast level is ${MINOR_MAX_ROAST_LEVEL}`);
    }

    const now = clock.now();
    const consentChanged = patch.trackingConsent !== undefined && patch.trackingConsent !== current.trackingConsent;
    await this.prisma.userSettings.update({
      where: { userId },
      data: {
        ...patch,
        quietHours: patch.quietHours as unknown as object | undefined,
        // trackingConsentAt = moment of the latest consent decision (given or withdrawn)
        ...(consentChanged ? { trackingConsentAt: now } : {}),
      },
    });

    if (consentChanged && patch.trackingConsent === false) {
      await this.markScreenTimeLimitCyclesIncomplete(userId, merged.timezone, now);
    }
    // TODO(spec §23): timezone change mid-period – cycles keep their stored dates; new cycles use the new timezone.
    return this.getMe(userId);
  }

  /** Consent withdrawn → current/future SCREEN_TIME_LIMIT cycles cannot be judged (spec §19.3). */
  private async markScreenTimeLimitCyclesIncomplete(userId: string, tz: string, now: Date) {
    const goals = await this.prisma.goal.findMany({ where: { userId, type: 'SCREEN_TIME_LIMIT', deletedAt: null } });
    if (!goals.length) return;
    await this.prisma.goalCycle.updateMany({
      where: { goalId: { in: goals.map((g) => g.id) }, periodEnd: { gte: keyToDate(localDateKey(now, tz)) }, completed: false },
      data: { dataComplete: false },
    });
  }

  async registerDeviceToken(userId: string, token: string, platform: string): Promise<void> {
    await this.loadUser(userId);
    await this.notifications.registerDeviceToken(userId, token, platform);
  }

  /**
   * Deletes the account and all personal data (spec §21) in one transaction.
   * Social rows where the user is actor/member/sender/recipient are removed explicitly (no FK cascade there).
   * TODO(spec §21): published group WeeklyReports keep existing and may still mention the user in their
   * stored content/inputStats and RankingSnapshot.entries – scrubbing rules undecided.
   * TODO(spec §15): group ownership on deletion undecided – provisional: transfer to the longest-standing
   * active member; an owned group without other members is deleted.
   */
  async deleteAccount(userId: string): Promise<void> {
    await this.loadUser(userId);
    await this.prisma.$transaction(
      async (tx) => {
        const owned = await tx.group.findMany({ where: { ownerId: userId } });
        for (const g of owned) {
          const heir = await tx.groupMember.findFirst({
            where: { groupId: g.id, userId: { not: userId }, leftAt: null },
            orderBy: { joinedAt: 'asc' },
          });
          if (heir) {
            await tx.group.update({ where: { id: g.id }, data: { ownerId: heir.userId } });
            await tx.groupMember.update({ where: { groupId_userId: { groupId: g.id, userId: heir.userId } }, data: { role: 'OWNER' } });
          } else {
            await tx.group.delete({ where: { id: g.id } });
          }
        }
        await tx.reaction.deleteMany({ where: { userId } });
        await tx.reportReaction.deleteMany({ where: { userId } });
        await tx.activityEvent.deleteMany({ where: { actorId: userId } });
        await tx.taunt.deleteMany({ where: { OR: [{ fromId: userId }, { toId: userId }] } });
        await tx.friendship.deleteMany({ where: { OR: [{ requesterId: userId }, { addresseeId: userId }] } });
        await tx.block.deleteMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
        await tx.groupMember.deleteMany({ where: { userId } });
        await tx.weeklyTitle.deleteMany({ where: { userId } });
        await tx.contentReport.deleteMany({ where: { reporterId: userId } });
        await tx.weeklyReport.deleteMany({ where: { userId } });
        // everything with a FK to User cascades (settings, goals, progress, screen time, xp, ai messages, …)
        await tx.user.delete({ where: { id: userId } });
      },
      { timeout: 30_000 },
    );
    this.logger.log(`Account ${userId} deleted`);
  }

  /** GET /me/export – TODO(spec §21): export format undecided; plain JSON dump of the user's own data. */
  async exportData(userId: string): Promise<Record<string, unknown>> {
    const user = await this.loadUser(userId);
    const p = this.prisma;
    const where = { userId };
    const [settings, stats, goals, progress, restDays, xpLedger, streaks, achievements, monitoredApps, screenTime, screenTimeSync, aiMessages] =
      await Promise.all([
        p.userSettings.findUnique({ where }),
        p.userStats.findUnique({ where }),
        p.goal.findMany({ where }),
        p.progressEntry.findMany({ where, orderBy: { occurredAt: 'asc' } }),
        p.restDay.findMany({ where }),
        p.xpLedgerEntry.findMany({ where }),
        p.streak.findMany({ where }),
        p.userAchievement.findMany({ where }),
        p.monitoredApp.findMany({ where }),
        p.screenTimeDaily.findMany({ where }),
        p.screenTimeSync.findMany({ where }),
        p.aiMessage.findMany({ where }),
      ]);
    const goalIds = goals.map((g) => g.id);
    const [checkpoints, cycles, versions] = await Promise.all([
      p.checkpoint.findMany({ where: { goalId: { in: goalIds } } }),
      p.goalCycle.findMany({ where: { goalId: { in: goalIds } } }),
      p.goalVersion.findMany({ where: { goalId: { in: goalIds } } }),
    ]);
    const [friendships, blocks, memberships, tauntsSent, tauntsReceived, activity] = await Promise.all([
      p.friendship.findMany({ where: { OR: [{ requesterId: userId }, { addresseeId: userId }] } }),
      p.block.findMany({ where: { blockerId: userId } }),
      p.groupMember.findMany({ where: { userId } }),
      p.taunt.findMany({ where: { fromId: userId } }),
      p.taunt.findMany({ where: { toId: userId } }),
      p.activityEvent.findMany({ where: { actorId: userId } }),
    ]);
    const { passwordHash: _omit, ...account } = user;
    return {
      exportedAt: clock.now().toISOString(),
      account,
      settings,
      stats,
      goals,
      checkpoints,
      cycles,
      goalVersions: versions,
      progress,
      restDays,
      xpLedger,
      streaks,
      achievements,
      monitoredApps,
      screenTime,
      screenTimeSync,
      aiMessages,
      social: { friendships, blocks, memberships, tauntsSent, tauntsReceived, activity },
    };
  }
}
