import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { AiService } from '../ai/ai.service';
import { NotificationsService } from '../notifications/notifications.service';
import { GamificationService } from '../gamification/gamification.service';
import { TAUNT_TEMPLATES } from '../shared';
import type { TauntDto } from '../shared';
import { SocialGraphService } from './social-graph.service';
import { SocialDataService } from './social-data.service';
import { buildTauntSharedFacts, leaksPrivateText } from './privacy';
import { badRequest, forbidden, notFound, rateLimited } from './errors';
import { addDays, localDateKey } from './time';
import {
  AI_TAUNT_MAX_LENGTH,
  PROVISIONAL_AI_TAUNT_FALLBACK_TEMPLATE,
  PROVISIONAL_MAX_TAUNTS_PER_PAIR_PER_DAY,
  PROVISIONAL_MAX_TAUNTS_PER_SENDER_PER_DAY,
  PROVISIONAL_TAUNT_WINDOW_MS,
} from './social.config';

export interface SendTauntBody {
  toUserId?: unknown;
  templateKey?: unknown;
  ai?: unknown;
  eventId?: unknown;
  groupId?: unknown;
}

/** Taunts (spec §15). No open chat – only templates or AI text built from privacy-filtered facts. */
@Injectable()
export class TauntsService {
  private readonly logger = new Logger(TauntsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly graph: SocialGraphService,
    private readonly data: SocialDataService,
    @Inject(forwardRef(() => AiService)) private readonly ai: AiService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
  ) {}

  async send(me: string, body: SendTauntBody): Promise<TauntDto> {
    const toUserId = typeof body.toUserId === 'string' ? body.toUserId : '';
    if (!toUserId) throw badRequest('toUserId is required');
    if (toUserId === me) throw badRequest('Cannot taunt yourself', 'CANNOT_TAUNT_SELF');
    const templateKey = typeof body.templateKey === 'string' ? body.templateKey : undefined;
    const useAi = body.ai === true;
    if (!templateKey && !useAi) throw badRequest('templateKey or ai:true is required');
    const template = templateKey ? TAUNT_TEMPLATES.find((t) => t.key === templateKey) : undefined;
    if (templateKey && !template) throw badRequest('Unknown templateKey', 'UNKNOWN_TEMPLATE');
    const groupId = typeof body.groupId === 'string' ? body.groupId : undefined;
    const eventId = typeof body.eventId === 'string' ? body.eventId : undefined;

    await this.assertCanTaunt(me, toUserId, groupId);
    if (eventId) {
      const ev = await this.prisma.activityEvent.findUnique({ where: { id: eventId }, select: { actorId: true } });
      if (!ev || ev.actorId !== toUserId) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    }
    await this.assertRateLimit(me, toUserId);

    let text = template?.text ?? '';
    let aiGenerated = false;
    if (useAi && !template) {
      const generated = await this.generateAiText(me, toUserId);
      if (generated) {
        text = generated;
        aiGenerated = true;
      } else {
        text = TAUNT_TEMPLATES.find((t) => t.key === PROVISIONAL_AI_TAUNT_FALLBACK_TEMPLATE)!.text;
      }
    }
    const usedTemplate = aiGenerated ? null : (template?.key ?? PROVISIONAL_AI_TAUNT_FALLBACK_TEMPLATE);
    return this.deliver(me, toUserId, text, { templateKey: usedTemplate, aiGenerated, groupId, eventId });
  }

  /**
   * DONT_BELIEVE reaction → taunt-like push (spec §19.5). Never throws, silently skipped when not allowed
   * (taunts disabled, blocked, rate-limited). Has NO XP / ranking effect.
   */
  async trySendDontBelieve(me: string, toUserId: string, eventId: string): Promise<boolean> {
    if (me === toUserId) return false;
    try {
      await this.assertCanTaunt(me, toUserId);
      await this.assertRateLimit(me, toUserId);
      const text = TAUNT_TEMPLATES.find((t) => t.key === 'DONT_BELIEVE')!.text;
      await this.deliver(me, toUserId, text, { templateKey: 'DONT_BELIEVE', aiGenerated: false, eventId });
      return true;
    } catch {
      return false;
    }
  }

  async listReceived(me: string): Promise<TauntDto[]> {
    const blocked = await this.graph.blockedIds(me);
    const rows = await this.prisma.taunt.findMany({ where: { toId: me, fromId: { notIn: [...blocked] } }, orderBy: { createdAt: 'desc' }, take: 100 });
    const users = await this.graph.publicUsers(rows.map((r) => r.fromId));
    return rows.map((r) => ({ id: r.id, from: users.get(r.fromId)!, text: r.text, aiGenerated: r.aiGenerated, createdAt: r.createdAt.toISOString(), readAt: r.readAt?.toISOString() ?? null }));
  }

  async markRead(me: string, id: string): Promise<void> {
    const t = await this.prisma.taunt.findUnique({ where: { id } });
    if (!t || t.toId !== me) throw notFound('TAUNT_NOT_FOUND', 'Taunt not found');
    if (!t.readAt) await this.prisma.taunt.update({ where: { id }, data: { readAt: new Date() } });
  }

  // ───────────── checks

  /** target opted in, not blocked, friends or co-members, group (if given) shared and not muted by target. */
  async assertCanTaunt(me: string, toUserId: string, groupId?: string): Promise<void> {
    const target = await this.prisma.user.findFirst({ where: { id: toUserId, deletedAt: null }, select: { id: true } });
    if (!target) throw notFound('USER_NOT_FOUND', 'User not found');
    if (await this.graph.isBlockedEither(me, toUserId)) throw notFound('USER_NOT_FOUND', 'User not found');
    const settings = (await this.data.settings([toUserId])).get(toUserId)!;
    if (!settings.tauntsEnabled) throw forbidden('Target does not accept taunts', 'TAUNTS_DISABLED');
    if (groupId) {
      const ms = await this.prisma.groupMember.findMany({ where: { groupId, userId: { in: [me, toUserId] }, leftAt: null } });
      const mine = ms.find((m) => m.userId === me);
      const theirs = ms.find((m) => m.userId === toUserId);
      if (!mine || !theirs) throw forbidden('Not members of the same group', 'NOT_CONNECTED');
      if (theirs.muted) throw forbidden('Target muted this group', 'GROUP_MUTED');
      return;
    }
    const [friends, groups] = await Promise.all([this.graph.areFriends(me, toUserId), this.graph.sharedActiveGroupIds(me, toUserId)]);
    if (!friends && !groups.length) throw forbidden('You are not friends and share no group', 'NOT_CONNECTED');
  }

  async assertRateLimit(me: string, toUserId: string): Promise<void> {
    const since = new Date(Date.now() - PROVISIONAL_TAUNT_WINDOW_MS);
    const [bySender, byPair] = await Promise.all([
      this.prisma.taunt.count({ where: { fromId: me, createdAt: { gte: since } } }),
      this.prisma.taunt.count({ where: { fromId: me, toId: toUserId, createdAt: { gte: since } } }),
    ]);
    if (bySender >= PROVISIONAL_MAX_TAUNTS_PER_SENDER_PER_DAY) throw rateLimited('Daily taunt limit reached');
    if (byPair >= PROVISIONAL_MAX_TAUNTS_PER_PAIR_PER_DAY) throw rateLimited('Daily taunt limit for this person reached');
  }

  // ───────────── internals

  /** sharedFacts built ONLY via privacy filters for the sender as viewer; output checked for private leaks. */
  async generateAiText(me: string, toUserId: string): Promise<string | null> {
    try {
      const rel = await this.graph.relation(me, toUserId);
      const settings = (await this.data.settings([toUserId])).get(toUserId)!;
      const [user, stats, goals] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: toUserId }, select: { username: true } }),
        this.gamification.getProfileStats(toUserId),
        this.data.currentGoalsForPrivacy(toUserId, settings.timezone),
      ]);
      const to = localDateKey(new Date(), settings.timezone);
      const st = settings.screenTimeVisibility === 'PRIVATE' ? null : (await this.data.screenTime([toUserId], addDays(to, -6), to)).get(toUserId);
      const facts = buildTauntSharedFacts({
        rel,
        target: { username: user?.username ?? '', level: stats.level, rank: stats.rank, globalStreak: stats.globalStreak },
        goals,
        screenTimeVisibility: settings.screenTimeVisibility,
        screenTimeDays: st?.days ?? [],
      });
      const text = await this.ai.generateTaunt(me, toUserId, facts);
      if (!text || !text.trim() || text.length > AI_TAUNT_MAX_LENGTH) return null;
      const privateTitles = goals.filter((g) => g.visibility === 'PRIVATE').map((g) => g.title);
      if (leaksPrivateText(text, [...privateTitles, ...(await this.data.privateGoalTitles(toUserId))])) {
        this.logger.warn('AI taunt rejected: contained private data');
        return null;
      }
      return text.trim();
    } catch (e) {
      this.logger.warn(`AI taunt failed: ${(e as Error).message}`);
      return null;
    }
  }

  private async deliver(
    from: string,
    to: string,
    text: string,
    opts: { templateKey: string | null; aiGenerated: boolean; groupId?: string; eventId?: string },
  ): Promise<TauntDto> {
    const t = await this.prisma.taunt.create({
      data: { fromId: from, toId: to, text, templateKey: opts.templateKey, aiGenerated: opts.aiGenerated, groupId: opts.groupId ?? null, eventId: opts.eventId ?? null },
    });
    const sender = await this.graph.publicUser(from);
    try {
      await this.notifications.sendPush(to, `${sender.username} Cię zaczepia`, text, { type: 'TAUNT', tauntId: t.id });
    } catch (e) {
      this.logger.warn(`taunt push failed: ${(e as Error).message}`);
    }
    return { id: t.id, from: sender, text: t.text, aiGenerated: t.aiGenerated, createdAt: t.createdAt.toISOString(), readAt: null };
  }
}
