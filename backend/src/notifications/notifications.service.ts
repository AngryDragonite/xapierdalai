import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import type { AiMessage, UserSettings } from '@prisma/client';
import { AiService } from '../ai/ai.service';
import { AiContextBuilder, clampLevel } from '../ai/context/context-builder';
import { PrismaService } from '../common/prisma.service';
import type { NotificationTrigger, Personality } from '../shared';
import { addDays, dayKeyToDate, localParts, localToUtc } from './local-time';
import {
  GOAL_RELATED_TRIGGERS,
  KIND_SENDING,
  KIND_SLOT,
  PLANNER_CRON,
  PROVISIONAL_PUSH_TITLE,
  PROVISIONAL_SLOT_MAX_LATENESS_MIN,
  PROVISIONAL_SOCIAL_PUSH_DAILY_LIMIT,
  PROVISIONAL_TRIGGER_MODE,
} from './notifications.config';
import { deriveTriggers, inRange, isAllowedMinute, nextAllowedMinute, parseQuietHours, pickTrigger, planSlots, remainingBudget, WindowSettings } from './planner';
import { PushService } from './push.service';

type Facts = Record<string, unknown>;

export function windowOf(s: Pick<UserSettings, 'notificationWindowStart' | 'notificationWindowEnd' | 'quietHours'>): WindowSettings {
  return { windowStart: s.notificationWindowStart, windowEnd: s.notificationWindowEnd, quietHours: parseQuietHours(s.quietHours) };
}

/** Strips ids (and other non-human keys) from event facts before they reach the model. */
export function sanitizeEventFacts(facts: Facts | undefined | null): Facts | null {
  if (!facts) return null;
  const out: Facts = {};
  for (const [k, v] of Object.entries(facts)) {
    if (/id$/i.test(k) || /^(clientOpId|token)$/i.test(k)) continue;
    if (v === null || ['string', 'number', 'boolean'].includes(typeof v)) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** CONTRACT (owner: backend-ai agent). Callers report events; this service decides (budget, quiet hours, rest days) whether/when to notify. */
@Injectable()
export class NotificationsService {
  private readonly log = new Logger('NotificationsService');
  /** pending low-priority triggers, picked at the next planned slot. TODO(spec §9): persist (see docs/requests/backend-ai.md) */
  private readonly pending = new Map<string, Map<NotificationTrigger, { facts: Facts; dayKey: string }>>();
  private readonly locks = new Map<string, Promise<unknown>>();
  private readonly socialCounts = new Map<string, number>();
  private ticking = false;

  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => AiService)) private readonly ai: AiService,
    private readonly context: AiContextBuilder,
    private readonly push: PushService,
  ) {}

  // ───────────────────────── public contract

  async onUserEvent(userId: string, trigger: NotificationTrigger, facts: Record<string, unknown> = {}): Promise<void> {
    try {
      await this.withUserLock(userId, () => this.handleEvent(userId, trigger, facts, new Date()));
    } catch (e) {
      this.log.error(`onUserEvent(${trigger}) failed for ${userId}: ${(e as Error).message}`);
    }
  }

  async registerDeviceToken(userId: string, token: string, platform: string): Promise<void> {
    if (!token) return;
    await this.prisma.deviceToken.upsert({
      where: { token },
      create: { userId, token, platform: platform || 'android' },
      update: { userId, platform: platform || 'android' },
    });
  }

  /** Generic push used by social/reports (taunts, new report). Separate from the AI daily budget. */
  async sendPush(userId: string, title: string, body: string, data: Record<string, string> = {}): Promise<void> {
    try {
      const s = await this.prisma.userSettings.findUnique({ where: { userId } });
      const tz = s?.timezone ?? 'Europe/Warsaw';
      const lp = localParts(new Date(), tz);
      // TODO(spec §9/§15): quiet hours for social pushes – provisional: skip the push (content stays in-app).
      if (s && parseQuietHours(s.quietHours).some((q) => inRange(lp.minuteOfDay, q))) {
        this.log.log(`social push skipped (quiet hours) for ${userId}`);
        return;
      }
      const key = `${userId}:${lp.dayKey}`;
      const n = this.socialCounts.get(key) ?? 0;
      if (n >= PROVISIONAL_SOCIAL_PUSH_DAILY_LIMIT) {
        this.log.log(`social push limit reached for ${userId}`);
        return;
      }
      this.socialCounts.set(key, n + 1);
      await this.push.sendToUser(userId, title, body, data);
    } catch (e) {
      this.log.error(`sendPush failed for ${userId}: ${(e as Error).message}`);
    }
  }

  /**
   * Admin panel: generate an AI notification for `trigger` right now and push it, bypassing the daily
   * budget, notification window and dedupe (the message is stored like any other and visible in-app).
   */
  async sendAdminAiNotification(userId: string, trigger: NotificationTrigger): Promise<{ title: string; body: string; delivered: number; isFallback: boolean } | null> {
    const now = new Date();
    const content = await this.generateFor(userId, trigger, null, now);
    if (!content) return null;
    const row = await this.prisma.aiMessage.create({
      data: {
        userId,
        kind: 'NOTIFICATION',
        trigger,
        personality: content.personality,
        roastLevel: content.roastLevel,
        content: content.text,
        model: content.model,
        isFallback: content.isFallback,
        scheduledFor: now,
        sentAt: now,
        budgetDayKey: null,
        promptTokens: content.inputTokens,
        outputTokens: content.outputTokens,
      },
    });
    const title = PROVISIONAL_PUSH_TITLE[row.personality as Personality] ?? 'XapierdalAI';
    const delivered = await this.push.sendToUser(userId, title, row.content, { type: 'AI_NOTIFICATION', messageId: row.id, trigger });
    return { title, body: row.content, delivered, isFallback: content.isFallback };
  }

  // ───────────────────────── events

  private async withUserLock<T>(userId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.locks.get(userId) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(fn);
    this.locks.set(userId, next);
    try {
      return await next;
    } finally {
      if (this.locks.get(userId) === next) this.locks.delete(userId);
    }
  }

  private async budgetState(userId: string, dayKey: string): Promise<{ used: number; slots: number }> {
    const [used, slots] = await Promise.all([
      this.prisma.aiMessage.count({ where: { userId, budgetDayKey: dayKey, kind: { in: ['NOTIFICATION', KIND_SENDING] } } }),
      this.prisma.aiMessage.count({ where: { userId, budgetDayKey: dayKey, kind: KIND_SLOT } }),
    ]);
    return { used, slots };
  }

  private async isRestingToday(userId: string, dayKey: string, weekday: number, goalId: string | null): Promise<boolean> {
    const rest = await this.prisma.restDay.findFirst({
      where: { userId, date: dayKeyToDate(dayKey), OR: [{ goalId: null }, ...(goalId ? [{ goalId }] : [])] },
    });
    if (rest) return true;
    if (goalId) {
      const g = await this.prisma.goal.findUnique({ where: { id: goalId }, select: { restWeekdays: true, status: true } });
      if (g && (g.restWeekdays.includes(weekday) || g.status === 'SUSPENDED')) return true;
    }
    return false;
  }

  private async handleEvent(userId: string, trigger: NotificationTrigger, facts: Facts, now: Date): Promise<void> {
    const s = await this.prisma.userSettings.findUnique({ where: { userId } });
    if (!s || !s.notificationsEnabled) return;
    const lp = localParts(now, s.timezone);
    const goalId = typeof facts.goalId === 'string' ? facts.goalId : null;
    if ((GOAL_RELATED_TRIGGERS.includes(trigger) || goalId) && (await this.isRestingToday(userId, lp.dayKey, lp.weekday, goalId))) return;

    if (PROVISIONAL_TRIGGER_MODE[trigger] === 'PENDING') {
      if (trigger === 'RANDOM_REMINDER') return;
      let m = this.pending.get(userId);
      if (!m) this.pending.set(userId, (m = new Map()));
      m.set(trigger, { facts, dayKey: lp.dayKey });
      return;
    }

    // IMMEDIATE: send now, or defer to the next allowed minute (quiet hours / outside window).
    const win = windowOf(s);
    let dayKey = lp.dayKey;
    let minute = nextAllowedMinute(win, lp.minuteOfDay);
    if (minute === null) {
      dayKey = addDays(dayKey, 1);
      minute = nextAllowedMinute(win, 0);
      if (minute === null) return; // no allowed time at all
    }
    const dup = await this.prisma.aiMessage.findFirst({
      where: { userId, trigger, budgetDayKey: dayKey, kind: { in: ['NOTIFICATION', KIND_SENDING] } },
      select: { id: true },
    });
    if (dup) return; // deduped per trigger per day

    const budget = s.dailyNotificationBudget;
    const { used, slots } = await this.budgetState(userId, dayKey);
    if (used >= budget) return;
    if (used + slots >= budget) {
      // events consume the same budget → cancel the latest not-yet-sent planned slot
      const last = await this.prisma.aiMessage.findFirst({
        where: { userId, kind: KIND_SLOT, budgetDayKey: dayKey },
        orderBy: { scheduledFor: 'desc' },
        select: { id: true },
      });
      if (!last) return;
      const del = await this.prisma.aiMessage.deleteMany({ where: { id: last.id, kind: KIND_SLOT } });
      if (del.count === 0) return;
    }

    const sendNow = dayKey === lp.dayKey && minute === lp.minuteOfDay;
    const scheduledFor = sendNow ? now : localToUtc(dayKey, minute, s.timezone);
    const content = await this.generateFor(userId, trigger, sanitizeEventFacts(facts), now);
    if (!content) return;
    const row = await this.prisma.aiMessage.create({
      data: {
        userId,
        kind: 'NOTIFICATION',
        trigger,
        personality: content.personality,
        roastLevel: content.roastLevel,
        content: content.text,
        model: content.model,
        isFallback: content.isFallback,
        scheduledFor,
        budgetDayKey: dayKey,
        promptTokens: content.inputTokens,
        outputTokens: content.outputTokens,
      },
    });
    if (sendNow) await this.deliver(row);
  }

  private async generateFor(userId: string, trigger: NotificationTrigger, event: Facts | null, now: Date) {
    const ctx = await this.context.build(userId, { trigger, event, now });
    if (!ctx) return null;
    const gen = await this.ai.generateText({
      kind: 'NOTIFICATION',
      personality: ctx.profile.personality,
      roastLevel: ctx.profile.roastLevel,
      trigger,
      facts: ctx.facts as unknown as Facts,
      forbiddenStrings: ctx.forbiddenStrings,
      gender: ctx.profile.gender,
    });
    return { text: gen.content, model: gen.model, isFallback: gen.isFallback, inputTokens: gen.inputTokens, outputTokens: gen.outputTokens, personality: ctx.profile.personality, roastLevel: ctx.profile.roastLevel };
  }

  private async deliver(row: AiMessage): Promise<void> {
    const claimed = await this.prisma.aiMessage.updateMany({ where: { id: row.id, sentAt: null }, data: { sentAt: new Date() } });
    if (claimed.count !== 1) return;
    const title = PROVISIONAL_PUSH_TITLE[row.personality as Personality] ?? 'XapierdalAI';
    await this.push.sendToUser(row.userId, title, row.content, { type: 'AI_NOTIFICATION', messageId: row.id, trigger: row.trigger ?? '' });
  }

  // ───────────────────────── planner cron

  @Cron(PLANNER_CRON)
  async tick(now: Date = new Date()): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      let cursor: string | undefined;
      for (;;) {
        const batch = await this.prisma.userSettings.findMany({
          where: { notificationsEnabled: true, user: { deletedAt: null } },
          orderBy: { userId: 'asc' },
          take: 500,
          ...(cursor ? { skip: 1, cursor: { userId: cursor } } : {}),
        });
        if (!batch.length) break;
        for (const s of batch) {
          try {
            await this.withUserLock(s.userId, () => this.planUser(s, now));
          } catch (e) {
            this.log.error(`planning failed for ${s.userId}: ${(e as Error).message}`);
          }
        }
        cursor = batch[batch.length - 1].userId;
        if (batch.length < 500) break;
      }

      const dueSlots = await this.prisma.aiMessage.findMany({ where: { kind: KIND_SLOT, scheduledFor: { lte: now } }, take: 500 });
      for (const slot of dueSlots) {
        try {
          await this.withUserLock(slot.userId, () => this.fireSlot(slot, now));
        } catch (e) {
          this.log.error(`slot ${slot.id} failed: ${(e as Error).message}`);
          await this.prisma.aiMessage.deleteMany({ where: { id: slot.id, kind: KIND_SENDING } }).catch(() => undefined);
        }
      }

      const deferred = await this.prisma.aiMessage.findMany({ where: { kind: 'NOTIFICATION', sentAt: null, scheduledFor: { lte: now } }, take: 500 });
      for (const row of deferred) await this.deliver(row).catch((e) => this.log.error(`deliver failed: ${(e as Error).message}`));

      // slots stuck in SENDING (crash mid-send) free the budget after a while
      await this.prisma.aiMessage.deleteMany({ where: { kind: KIND_SENDING, scheduledFor: { lt: new Date(now.getTime() - 2 * 3_600_000) } } });
    } catch (e) {
      this.log.error(`planner tick failed: ${(e as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  /** Plans today's remaining budget as random jittered slots (only when nothing is planned yet). */
  async planUser(s: UserSettings, now: Date): Promise<number> {
    const lp = localParts(now, s.timezone);
    const { used, slots } = await this.budgetState(s.userId, lp.dayKey);
    if (slots > 0) return 0;
    const rem = remainingBudget(s.dailyNotificationBudget, used);
    if (rem === 0) return 0;
    const minutes = planSlots(windowOf(s), rem, lp.minuteOfDay);
    if (!minutes.length) return 0;
    await this.prisma.aiMessage.createMany({
      data: minutes.map((m) => ({
        userId: s.userId,
        kind: KIND_SLOT,
        personality: s.personality,
        roastLevel: clampLevel(s.roastLevel),
        content: '',
        scheduledFor: localToUtc(lp.dayKey, m, s.timezone),
        budgetDayKey: lp.dayKey,
      })),
    });
    return minutes.length;
  }

  private takePending(userId: string, dayKey: string): Map<NotificationTrigger, Facts> {
    const out = new Map<NotificationTrigger, Facts>();
    const m = this.pending.get(userId);
    if (!m) return out;
    for (const [t, v] of m) {
      if (v.dayKey === dayKey) out.set(t, v.facts);
      else m.delete(t);
    }
    return out;
  }

  async fireSlot(slot: AiMessage, now: Date): Promise<void> {
    const claim = await this.prisma.aiMessage.updateMany({ where: { id: slot.id, kind: KIND_SLOT }, data: { kind: KIND_SENDING } });
    if (claim.count !== 1) return;
    const drop = () => this.prisma.aiMessage.deleteMany({ where: { id: slot.id, kind: KIND_SENDING } });

    const s = await this.prisma.userSettings.findUnique({ where: { userId: slot.userId } });
    if (!s || !s.notificationsEnabled) return void (await drop());
    const lp = localParts(now, s.timezone);
    const late = slot.scheduledFor ? now.getTime() - slot.scheduledFor.getTime() > PROVISIONAL_SLOT_MAX_LATENESS_MIN * 60_000 : true;
    if (late || lp.dayKey !== slot.budgetDayKey || !isAllowedMinute(lp.minuteOfDay, windowOf(s))) return void (await drop());

    const ctx = await this.context.build(slot.userId, { now });
    if (!ctx) return void (await drop());
    const sentToday = await this.prisma.aiMessage.findMany({
      where: { userId: slot.userId, budgetDayKey: lp.dayKey, kind: 'NOTIFICATION', trigger: { not: null } },
      select: { trigger: true },
    });
    const pending = this.takePending(slot.userId, lp.dayKey);
    const trigger = pickTrigger(
      [...deriveTriggers(ctx.facts, ctx.localMinute), ...pending.keys()],
      new Set(sentToday.map((r) => r.trigger as string)),
      ctx.facts.isRestDay,
    );
    ctx.facts.trigger = trigger;
    ctx.facts.event = sanitizeEventFacts(pending.get(trigger));
    const gen = await this.ai.generateText({
      kind: 'NOTIFICATION',
      personality: ctx.profile.personality,
      roastLevel: ctx.profile.roastLevel,
      trigger,
      facts: ctx.facts as unknown as Facts,
      forbiddenStrings: ctx.forbiddenStrings,
      gender: ctx.profile.gender,
    });
    const row = await this.prisma.aiMessage.update({
      where: { id: slot.id },
      data: {
        kind: 'NOTIFICATION',
        trigger,
        personality: ctx.profile.personality,
        roastLevel: ctx.profile.roastLevel,
        content: gen.content,
        model: gen.model,
        isFallback: gen.isFallback,
        promptTokens: gen.inputTokens,
        outputTokens: gen.outputTokens,
      },
    });
    this.pending.get(slot.userId)?.delete(trigger);
    await this.deliver(row);
  }
}
