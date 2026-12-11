import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import type { ActivityEventDto, ActivityType, ReactionType, Visibility } from '../shared';
import { SocialGraphService } from './social-graph.service';
import { TauntsService } from './taunts.service';
import { canViewUser, renderActivityPayload, strictestVisibility } from './privacy';
import { badRequest, notFound } from './errors';
import { FEED_MAX_PAGE_SIZE, FEED_PAGE_SIZE, PROVISIONAL_DONT_BELIEVE_SENDS_PUSH } from './social.config';

const ACTIVITY_TYPES: ActivityType[] = ['TASK_DONE', 'LEVEL_UP', 'STREAK_RECORD', 'STREAK_LOST', 'LONG_GOAL_DONE', 'WEEKLY_REPORT', 'ACHIEVEMENT'];
export const REACTION_TYPES: ReactionType[] = ['RESPECT', 'LOL', 'DONT_BELIEVE'];
/** Raw payload keys that may be stored. Anything else from callers is dropped. */
const STORED_KEYS = ['goalTitle', 'percent', 'level', 'rank', 'streak', 'reportId', 'achievement'];

/**
 * CONTRACT (owner: backend-social agent). Publish activity; feed rendering applies privacy filters.
 * `publish` never throws (it runs inside other modules' flows).
 */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly graph: SocialGraphService,
    private readonly taunts: TauntsService,
  ) {}

  /**
   * Stores an ActivityEvent. When goalId is given the goal's visibility is captured at publish time;
   * PRIVATE goal → the event is stored WITHOUT title/percent (rendered as a generic "ukończył zadanie").
   * The goal title is taken from the goal itself (callers don't need to pass it).
   */
  async publish(actorId: string, type: ActivityType, payload: Record<string, unknown>, goalId?: string): Promise<void> {
    try {
      if (!ACTIVITY_TYPES.includes(type)) return;
      const clean: Record<string, unknown> = {};
      for (const k of STORED_KEYS) if (payload?.[k] !== undefined && payload[k] !== null) clean[k] = payload[k];
      let visibility: Visibility = 'PERCENT_ONLY';
      if (goalId) {
        const goal = await this.prisma.goal.findUnique({ where: { id: goalId }, select: { title: true, visibility: true, userId: true } });
        if (!goal || goal.userId !== actorId) {
          visibility = 'PRIVATE';
          delete clean.goalTitle;
          delete clean.percent;
        } else {
          visibility = goal.visibility as Visibility;
          if (visibility === 'PRIVATE') {
            delete clean.goalTitle;
            delete clean.percent;
            delete clean.streak;
          } else if (visibility === 'PERCENT_ONLY') {
            delete clean.goalTitle;
          } else {
            clean.goalTitle = goal.title;
          }
        }
      } else {
        // no goal → never store a goal title
        delete clean.goalTitle;
      }
      await this.prisma.activityEvent.create({
        data: { actorId, type, payload: clean as Prisma.InputJsonValue, goalId: goalId ?? null, visibility },
      });
    } catch (e) {
      this.logger.warn(`publish failed (${type}): ${(e as Error).message}`);
    }
  }

  /**
   * Feed: own + friends + active co-members (groups muted by the viewer excluded unless groupId is given).
   * Blocked users (either direction) excluded. Cursor = id of the last item of the previous page.
   */
  async feed(me: string, opts: { groupId?: string; cursor?: string; limit?: number }): Promise<{ items: ActivityEventDto[]; nextCursor: string | null }> {
    const limit = Math.min(Math.max(1, opts.limit ?? FEED_PAGE_SIZE), FEED_MAX_PAGE_SIZE);
    const blocked = await this.graph.blockedIds(me);
    let actorIds: string[];
    if (opts.groupId) {
      const mine = await this.prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: opts.groupId, userId: me } } });
      if (!mine || mine.leftAt) throw notFound('GROUP_NOT_FOUND', 'Group not found');
      const members = await this.prisma.groupMember.findMany({ where: { groupId: opts.groupId, leftAt: null } });
      actorIds = members.map((m) => m.userId);
    } else {
      const [friends, coMembers] = await Promise.all([this.graph.friendIds(me), this.graph.coMemberIds(me, true)]);
      actorIds = [me, ...friends, ...coMembers];
    }
    actorIds = [...new Set(actorIds)].filter((id) => !blocked.has(id));

    const rows = await this.prisma.activityEvent.findMany({
      where: { actorId: { in: actorIds } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
      include: { reactions: true },
    });
    const page = rows.slice(0, limit);
    const nextCursor = rows.length > limit ? page[page.length - 1].id : null;

    // privacy only tightens: current goal visibility applies if stricter than at publish time
    const goalIds = [...new Set(page.map((r) => r.goalId).filter((x): x is string => !!x))];
    const goals = goalIds.length ? await this.prisma.goal.findMany({ where: { id: { in: goalIds } }, select: { id: true, visibility: true } }) : [];
    const users = await this.graph.publicUsers(page.map((r) => r.actorId), opts.groupId);

    const items = page.map((r): ActivityEventDto => {
      const current = goals.find((g) => g.id === r.goalId)?.visibility as Visibility | undefined;
      const vis = strictestVisibility(r.visibility as Visibility, current);
      return {
        id: r.id,
        actor: users.get(r.actorId)!,
        type: r.type as ActivityType,
        payload: renderActivityPayload(r.type as ActivityType, r.payload as Record<string, unknown>, vis, !!r.goalId, r.actorId === me),
        reactions: REACTION_TYPES.map((type) => ({
          type,
          count: r.reactions.filter((x) => x.type === type && !blocked.has(x.userId)).length,
          mine: r.reactions.some((x) => x.type === type && x.userId === me),
        })),
        createdAt: r.createdAt.toISOString(),
      };
    });
    return { items, nextCursor };
  }

  /**
   * Toggle a reaction. DONT_BELIEVE (spec §19.5): may send a taunt-like push and is counted for report
   * humor, but NEVER touches XP, anomalies or rankings – this method deliberately has no gamification dependency.
   */
  async toggleReaction(me: string, eventId: string, type: unknown): Promise<{ active: boolean }> {
    if (typeof type !== 'string' || !REACTION_TYPES.includes(type as ReactionType)) throw badRequest('Invalid reaction type');
    const ev = await this.prisma.activityEvent.findUnique({ where: { id: eventId }, select: { id: true, actorId: true } });
    if (!ev) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    const rel = await this.graph.relation(me, ev.actorId);
    if (!canViewUser(rel)) throw notFound('EVENT_NOT_FOUND', 'Event not found');
    const key = { eventId_userId_type: { eventId, userId: me, type } };
    const existing = await this.prisma.reaction.findUnique({ where: key });
    if (existing) {
      // removing is always allowed (also legacy reactions on one's own events)
      await this.prisma.reaction.delete({ where: key });
      return { active: false };
    }
    if (ev.actorId === me) throw badRequest('Cannot react to your own activity', 'INVALID_REACTION');
    await this.prisma.reaction.create({ data: { eventId, userId: me, type } });
    if (type === 'DONT_BELIEVE' && PROVISIONAL_DONT_BELIEVE_SENDS_PUSH) {
      await this.taunts.trySendDontBelieve(me, ev.actorId, eventId);
    }
    return { active: true };
  }
}
