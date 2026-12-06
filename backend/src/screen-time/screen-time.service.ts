import { Injectable, Logger, Inject, forwardRef } from '@nestjs/common';
import type { MonitoredApp, ScreenTimeDaily, ScreenTimeSync } from '@prisma/client';
import type { DataCompleteness, MonitoredAppDto, ScreenTimeDayDto, ScreenTimeSummaryDto } from '../shared';
import { PrismaService } from '../common/prisma.service';
import { clock } from '../common/clock';
import { badRequest } from '../common/errors';
import {
  dateToKey,
  diffDays,
  eachDay,
  keyToDate,
  localDateKey,
  localDayLengthMs,
  periodBounds,
  previousPeriodBounds,
  startOfLocalDay,
  type DateKey,
} from '../common/time';
import { AiService } from '../ai/ai.service';
import { GamificationService } from '../gamification/gamification.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CyclesService } from '../goals/cycles.service';
import { DEFAULT_TIMEZONE } from '../goals/goals.service';
import { MonitoredAppBody, ScreenTimeUploadBody } from './screen-time.dto';
import { dayCompleteness, rangeCompleteness, validateUpload } from './screen-time.rules';
import {
  PROVISIONAL_CLOCK_SKEW_ANOMALY_MS,
  PROVISIONAL_MAX_MONITORED_APPS,
  PROVISIONAL_MAX_UPLOAD_AGE_DAYS,
  PROVISIONAL_SCREEN_TIME_TOLERANCE_MS,
} from './screen-time.constants';

export type ExceededLimit = ScreenTimeSummaryDto['exceededLimits'][number];

const toMinutes = (ms: number) => Math.round((ms / 60_000) * 10) / 10;
const clampInt32 = (n: number) => Math.max(-2_147_483_648, Math.min(2_147_483_647, Math.round(n)));

/** Usage per package per day, summed across devices. TODO(spec §10): multi-device overlap is not de-duplicated. */
function aggregate(rows: ScreenTimeDaily[]): Map<DateKey, Map<string, { foregroundMs: number; launches: number | null }>> {
  const out = new Map<DateKey, Map<string, { foregroundMs: number; launches: number | null }>>();
  for (const r of rows) {
    const day = dateToKey(r.date);
    const perDay = out.get(day) ?? new Map();
    out.set(day, perDay);
    const cur = perDay.get(r.packageName) ?? { foregroundMs: 0, launches: null };
    cur.foregroundMs += r.foregroundMs;
    if (r.launches !== null) cur.launches = (cur.launches ?? 0) + r.launches;
    perDay.set(r.packageName, cur);
  }
  return out;
}

@Injectable()
export class ScreenTimeService {
  private readonly logger = new Logger(ScreenTimeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cycles: CyclesService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
    @Inject(forwardRef(() => NotificationsService)) private readonly notifications: NotificationsService,
    @Inject(forwardRef(() => AiService)) private readonly ai: AiService,
  ) {}

  private async settings(userId: string) {
    const s = await this.prisma.userSettings.findUnique({ where: { userId } });
    return { tz: s?.timezone ?? DEFAULT_TIMEZONE, consent: s?.trackingConsent ?? false };
  }

  private flag(userId: string, type: string, details: Record<string, unknown>) {
    return this.gamification.flagAnomaly(userId, type, details).catch((e: unknown) => this.logger.warn(`flagAnomaly failed: ${String(e)}`));
  }

  // ───────────────────────── monitored apps

  async getApps(userId: string): Promise<MonitoredAppDto[]> {
    const apps = await this.prisma.monitoredApp.findMany({ where: { userId }, orderBy: { label: 'asc' } });
    return apps.map((a) => ({ packageName: a.packageName, label: a.label, countsAsDistraction: a.countsAsDistraction, dailyLimitMinutes: a.dailyLimitMinutes }));
  }

  /** Replaces the whole list. */
  async putApps(userId: string, apps: MonitoredAppBody[]): Promise<MonitoredAppDto[]> {
    if (apps.length > PROVISIONAL_MAX_MONITORED_APPS) throw badRequest('VALIDATION_FAILED', `At most ${PROVISIONAL_MAX_MONITORED_APPS} monitored apps`);
    if (new Set(apps.map((a) => a.packageName)).size !== apps.length) throw badRequest('VALIDATION_FAILED', 'Duplicate packageName');
    await this.prisma.$transaction(async (tx) => {
      await tx.monitoredApp.deleteMany({ where: { userId, packageName: { notIn: apps.map((a) => a.packageName) } } });
      for (const a of apps) {
        const data = { label: a.label, countsAsDistraction: a.countsAsDistraction, dailyLimitMinutes: a.dailyLimitMinutes ?? null };
        await tx.monitoredApp.upsert({
          where: { userId_packageName: { userId, packageName: a.packageName } },
          create: { userId, packageName: a.packageName, ...data },
          update: data,
        });
      }
    });
    return this.getApps(userId);
  }

  // ───────────────────────── upload

  async upload(userId: string, body: ScreenTimeUploadBody): Promise<{ accepted: boolean; completeness: DataCompleteness }> {
    const { tz, consent } = await this.settings(userId);
    // consent withdrawn (spec §21) → nothing is stored
    if (!consent) return { accepted: false, completeness: 'NO_PERMISSION' };

    const now = clock.now();
    const todayKey = localDateKey(now, tz);
    // TODO(spec §23): device timezone different from the profile timezone (travel) is not handled – profile tz wins
    if (body.date > todayKey) throw badRequest('DATE_IN_FUTURE', 'Screen-time date is in the future');
    if (diffDays(body.date, todayKey) > PROVISIONAL_MAX_UPLOAD_AGE_DAYS) throw badRequest('DATE_TOO_OLD', `Screen-time older than ${PROVISIONAL_MAX_UPLOAD_AGE_DAYS} days is not accepted`);

    const date = keyToDate(body.date);
    const collectedAt = new Date(body.collectedAt);
    const clockSkewMs = clampInt32(collectedAt.getTime() - now.getTime());
    const anomalies: { type: string; details: Record<string, unknown> }[] = [];
    if (Math.abs(clockSkewMs) > PROVISIONAL_CLOCK_SKEW_ANOMALY_MS) {
      anomalies.push({ type: 'CLOCK_SKEW', details: { deviceId: body.deviceId, date: body.date, clockSkewMs } });
    }
    const syncKey = { userId_deviceId_date: { userId, deviceId: body.deviceId, date } };
    const prevSync = await this.prisma.screenTimeSync.findUnique({ where: syncKey });

    if (!body.permissionGranted) {
      if (prevSync?.permissionGranted) anomalies.push({ type: 'SCREEN_TIME_PERMISSION_LOST', details: { deviceId: body.deviceId, date: body.date } });
      await this.prisma.screenTimeSync.upsert({
        where: syncKey,
        create: { userId, deviceId: body.deviceId, date, permissionGranted: false, complete: false, lastSyncAt: now, clockSkewMs },
        update: { permissionGranted: false, complete: false, lastSyncAt: now, clockSkewMs },
      });
      for (const a of anomalies) await this.flag(userId, a.type, a.details);
      await this.cycles.syncScreenTimeLimitGoals(userId, body.date, tz, now);
      return { accepted: true, completeness: await this.completenessOf(userId, body.date, consent) };
    }

    const elapsedMs = body.date === todayKey ? now.getTime() - startOfLocalDay(todayKey, tz).getTime() : localDayLengthMs(body.date, tz);
    const check = validateUpload(body, { elapsedMs });
    anomalies.push(...check.anomalies);
    if (check.errors.length) {
      for (const a of anomalies) await this.flag(userId, a.type, a.details);
      throw badRequest('SCREEN_TIME_INVALID', check.errors.join('; '));
    }

    // data disappearing / decreasing for the same device & day is suspicious, never punished (spec §19.4)
    const existing = await this.prisma.screenTimeDaily.findMany({ where: { userId, deviceId: body.deviceId, date } });
    const incoming = new Map(body.apps.map((a) => [a.packageName, a]));
    const decreased = existing
      .filter((r) => (incoming.get(r.packageName)?.foregroundMs ?? 0) < r.foregroundMs - PROVISIONAL_SCREEN_TIME_TOLERANCE_MS)
      .map((r) => ({ packageName: r.packageName, previousMs: r.foregroundMs, newMs: incoming.get(r.packageName)?.foregroundMs ?? null }));
    if (decreased.length) anomalies.push({ type: 'SCREEN_TIME_DECREASED', details: { deviceId: body.deviceId, date: body.date, apps: decreased } });

    const before = aggregate(await this.prisma.screenTimeDaily.findMany({ where: { userId, date } })).get(body.date) ?? new Map();

    await this.prisma.$transaction(async (tx) => {
      for (const a of body.apps) {
        const data = {
          foregroundMs: a.foregroundMs,
          launches: a.launches ?? null,
          longestSessionMs: a.longestSessionMs,
          nightMs: a.nightMs,
          hourlyMs: a.hourlyMs,
        };
        await tx.screenTimeDaily.upsert({
          where: { userId_deviceId_date_packageName: { userId, deviceId: body.deviceId, date, packageName: a.packageName } },
          create: { userId, deviceId: body.deviceId, date, packageName: a.packageName, ...data },
          update: data,
        });
      }
      await tx.screenTimeSync.upsert({
        where: syncKey,
        create: { userId, deviceId: body.deviceId, date, permissionGranted: true, complete: body.complete, lastSyncAt: now, clockSkewMs },
        update: { permissionGranted: true, complete: body.complete, lastSyncAt: now, clockSkewMs },
      });
    });
    for (const a of anomalies) await this.flag(userId, a.type, a.details);

    if (body.date === todayKey) await this.notifyMonitoredAppLimits(userId, body.date, before);
    await this.cycles.syncScreenTimeLimitGoals(userId, body.date, tz, now);
    return { accepted: true, completeness: await this.completenessOf(userId, body.date, consent) };
  }

  /** LIMIT_EXCEEDED for per-app daily limits (MonitoredApp.dailyLimitMinutes) crossed by this upload. */
  private async notifyMonitoredAppLimits(userId: string, dayKey: DateKey, before: Map<string, { foregroundMs: number }>) {
    const apps = await this.prisma.monitoredApp.findMany({ where: { userId, dailyLimitMinutes: { not: null } } });
    if (!apps.length) return;
    const after = aggregate(await this.prisma.screenTimeDaily.findMany({ where: { userId, date: keyToDate(dayKey) } })).get(dayKey) ?? new Map();
    for (const app of apps) {
      const limitMs = (app.dailyLimitMinutes as number) * 60_000;
      const prev = before.get(app.packageName)?.foregroundMs ?? 0;
      const cur = after.get(app.packageName)?.foregroundMs ?? 0;
      if (prev <= limitMs && cur > limitMs) {
        await this.notifications
          .onUserEvent(userId, 'LIMIT_EXCEEDED', {
            packageName: app.packageName,
            label: app.label,
            usedMinutes: toMinutes(cur),
            limitMinutes: app.dailyLimitMinutes,
            dayKey,
          })
          .catch((e: unknown) => this.logger.warn(`LIMIT_EXCEEDED notification failed: ${String(e)}`));
      }
    }
  }

  private async completenessOf(userId: string, dayKey: DateKey, consent: boolean): Promise<DataCompleteness> {
    const syncs = await this.prisma.screenTimeSync.findMany({ where: { userId, date: keyToDate(dayKey) } });
    return dayCompleteness(syncs, consent);
  }

  // ───────────────────────── reads

  private async loadRange(userId: string, from: DateKey, to: DateKey) {
    const range = { gte: keyToDate(from), lte: keyToDate(to) };
    const [rows, syncs] = await Promise.all([
      this.prisma.screenTimeDaily.findMany({ where: { userId, date: range } }),
      this.prisma.screenTimeSync.findMany({ where: { userId, date: range } }),
    ]);
    return { rows, syncs };
  }

  private buildDays(days: DateKey[], rows: ScreenTimeDaily[], syncs: ScreenTimeSync[], apps: MonitoredApp[], consent: boolean): ScreenTimeDayDto[] {
    const agg = aggregate(rows);
    const appBy = new Map(apps.map((a) => [a.packageName, a]));
    return days.map((day) => {
      const perPkg = agg.get(day) ?? new Map();
      const daySyncs = syncs.filter((s) => dateToKey(s.date) === day);
      const list = [...perPkg.entries()]
        .map(([packageName, v]) => ({
          packageName,
          label: appBy.get(packageName)?.label ?? packageName,
          foregroundMs: v.foregroundMs,
          launches: v.launches,
          limitMinutes: appBy.get(packageName)?.dailyLimitMinutes ?? null,
        }))
        .sort((a, b) => b.foregroundMs - a.foregroundMs);
      return {
        date: day,
        completeness: dayCompleteness(daySyncs, consent),
        totalMs: list.reduce((s, a) => s + a.foregroundMs, 0),
        apps: list,
      };
    });
  }

  /**
   * Exceeded limits in a range: per-app daily limits (worst day per app – TODO(spec §10): how to present
   * multi-day ranges undecided) + SCREEN_TIME_LIMIT goal cycles overlapping the range with usage > target.
   */
  private async exceededLimits(userId: string, from: DateKey, to: DateKey, days: ScreenTimeDayDto[], apps: MonitoredApp[]): Promise<ExceededLimit[]> {
    const out: ExceededLimit[] = [];
    for (const app of apps) {
      if (app.dailyLimitMinutes === null) continue;
      let worst = 0;
      for (const d of days) worst = Math.max(worst, d.apps.find((a) => a.packageName === app.packageName)?.foregroundMs ?? 0);
      const used = toMinutes(worst);
      if (used > app.dailyLimitMinutes) out.push({ packageName: app.packageName, label: app.label, usedMinutes: used, limitMinutes: app.dailyLimitMinutes });
    }
    const goals = await this.prisma.goal.findMany({ where: { userId, type: 'SCREEN_TIME_LIMIT', deletedAt: null } });
    if (goals.length) {
      const cycles = await this.prisma.goalCycle.findMany({
        where: { goalId: { in: goals.map((g) => g.id) }, periodStart: { lte: keyToDate(to) }, periodEnd: { gte: keyToDate(from) } },
      });
      for (const c of cycles) {
        if (c.achieved <= c.target) continue;
        const g = goals.find((x) => x.id === c.goalId)!;
        out.push({ packageName: g.limitedPackages.join(','), label: g.title, usedMinutes: c.achieved, limitMinutes: c.target });
      }
    }
    return out;
  }

  /** Today's totals for the dashboard. null when tracking consent is off. */
  async todayOverview(userId: string, tz: string, now: Date = clock.now()) {
    const { consent } = await this.settings(userId);
    const todayKey = localDateKey(now, tz);
    const [{ rows, syncs }, apps] = await Promise.all([this.loadRange(userId, todayKey, todayKey), this.prisma.monitoredApp.findMany({ where: { userId } })]);
    const days = this.buildDays([todayKey], rows, syncs, apps, consent);
    const exceeded = await this.exceededLimits(userId, todayKey, todayKey, days, apps);
    return {
      screenTimeToday: consent ? { totalMs: days[0].totalMs, completeness: days[0].completeness } : null,
      exceededLimits: exceeded,
    };
  }

  async summary(userId: string, range: 'DAY' | 'WEEK' | 'MONTH' = 'DAY', date?: string): Promise<ScreenTimeSummaryDto> {
    const { tz, consent } = await this.settings(userId);
    const todayKey = localDateKey(clock.now(), tz);
    const anchor = date ?? todayKey;
    if (anchor > todayKey) throw badRequest('DATE_IN_FUTURE', 'date is in the future');
    const { start, end } = periodBounds(range, anchor);
    const prev = previousPeriodBounds(range, anchor);
    const lastKey = end < todayKey ? end : todayKey;
    const dayKeys = eachDay(start, lastKey);

    const [{ rows, syncs }, apps] = await Promise.all([this.loadRange(userId, prev.start, end), this.prisma.monitoredApp.findMany({ where: { userId } })]);
    const inRange = (k: DateKey, a: DateKey, b: DateKey) => k >= a && k <= b;
    const cur = rows.filter((r) => inRange(dateToKey(r.date), start, end));
    const prevRows = rows.filter((r) => inRange(dateToKey(r.date), prev.start, prev.end));
    const prevSyncs = syncs.filter((s) => inRange(dateToKey(s.date), prev.start, prev.end) && s.permissionGranted);

    const days = this.buildDays(dayKeys, cur, syncs, apps, consent);
    const [exceededLimits, aiComment] = await Promise.all([
      this.exceededLimits(userId, start, end, days, apps),
      this.ai.getComment(userId, 'SCREEN_TIME_COMMENT').catch(() => null),
    ]);
    return {
      range,
      from: start,
      to: end,
      totalMs: days.reduce((s, d) => s + d.totalMs, 0),
      // null = no data for the previous period (≠ 0 minutes)
      previousTotalMs: prevSyncs.length ? prevRows.reduce((s, r) => s + r.foregroundMs, 0) : null,
      days,
      completeness: rangeCompleteness(days.map((d) => d.completeness)),
      exceededLimits,
      aiComment,
    };
  }
}

