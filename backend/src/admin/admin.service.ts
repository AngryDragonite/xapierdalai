import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import type {
  AdminAuditEntryDto,
  AdminContentReportDto,
  AdminGenerateReportResultDto,
  AdminGoalDetailDto,
  AdminGroupListItemDto,
  AdminLegendaryResultDto,
  AdminNotifyResultDto,
  AdminPasswordResetEmailResultDto,
  AdminPasswordResetResultDto,
  AdminStatsDto,
  AdminUserDetailDto,
  AdminUserListItemDto,
  ContentReportStatus,
  ContentReportTarget,
  Gender,
  GoalDto,
  UserRole,
} from '../shared';
import { PrismaService } from '../common/prisma.service';
import { badRequest, conflict, notFound } from '../common/errors';
import { isUniqueViolation } from '../common/prisma-errors';
import { BCRYPT_ROUNDS } from '../auth/auth.constants';
import { PasswordResetService } from '../auth/password-reset.service';
import { UsersService } from '../users/users.service';
import { currentAge, isMinorAge } from '../users/age';
import { GoalsService } from '../goals/goals.service';
import type { UpdateGoalBody } from '../goals/dto/goal.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { PushService } from '../notifications/push.service';
import { GamificationService } from '../gamification/gamification.service';
import { ReportGeneratorService } from '../reports/report-generator.service';
import { addDays, dayKeyToDate, localParts, weekdayOf } from '../notifications/local-time';
import type { AdminCreateUserBody, AdminNotifyBody, AdminResolveReportBody } from './admin.dto';

const PAGE_SIZE = 50;
/** TODO(spec §21): moderation push copy is provisional. */
const WARN_TITLE = 'Ostrzeżenie od moderacji';
const DEFAULT_WARN_BODY = 'Twoje treści zostały zgłoszone i naruszają zasady XapierdalAI. Kolejne naruszenie = blokada konta.';
const LEGENDARY_PUSH_TITLE = 'Legendarna pochwała';
const LEGENDARY_PUSH_BODY = 'Stało się. Ktoś jest z Ciebie dumny. Otwórz apkę, zanim się rozmyśli.';

type UserRow = Prisma.UserGetPayload<{ include: { stats: true; _count: { select: { goals: { where: { status: 'ACTIVE'; deletedAt: null } }; deviceTokens: true } } } }>;

/** Monday (YYYY-MM-DD) of the week containing `now` in `tz`. */
export function currentWeekStart(now: Date, tz: string): string {
  const day = localParts(now, tz).dayKey;
  return addDays(day, -((weekdayOf(day) + 6) % 7));
}

/** Readable temporary password (no ambiguous characters). */
export function temporaryPassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(14);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

@Injectable()
export class AdminService {
  private readonly log = new Logger('AdminService');

  constructor(
    private readonly prisma: PrismaService,
    private readonly users: UsersService,
    private readonly goals: GoalsService,
    private readonly notifications: NotificationsService,
    private readonly push: PushService,
    private readonly gamification: GamificationService,
    private readonly reports: ReportGeneratorService,
    private readonly passwordReset: PasswordResetService,
  ) {}

  // ───────────────────────── audit

  private async audit(adminId: string, action: string, targetType: string, targetId: string | null, details?: Record<string, unknown>) {
    await this.prisma.adminAuditLog.create({
      data: { adminId, action, targetType, targetId, details: (details ?? undefined) as Prisma.InputJsonValue | undefined },
    });
  }

  async auditLog(page = 1): Promise<AdminAuditEntryDto[]> {
    const rows = await this.prisma.adminAuditLog.findMany({ orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
    const names = await this.usernames(rows.map((r) => r.adminId));
    return rows.map((r) => ({
      id: r.id,
      adminId: r.adminId,
      adminUsername: names.get(r.adminId) ?? null,
      action: r.action,
      targetType: r.targetType,
      targetId: r.targetId,
      details: r.details,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  private async usernames(ids: (string | null | undefined)[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids.filter((x): x is string => !!x))];
    if (!unique.length) return new Map();
    const rows = await this.prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, username: true } });
    return new Map(rows.map((r) => [r.id, r.username]));
  }

  // ───────────────────────── dashboard

  async stats(): Promise<AdminStatsDto> {
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const [users, bannedUsers, groups, openReports, goals, activeRows] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({ where: { deletedAt: null, bannedAt: { not: null } } }),
      this.prisma.group.count(),
      this.prisma.contentReport.count({ where: { status: 'OPEN' } }),
      this.prisma.goal.count({ where: { deletedAt: null } }),
      this.prisma.progressEntry.findMany({ where: { occurredAt: { gte: weekAgo } }, distinct: ['userId'], select: { userId: true } }),
    ]);
    return { users, activeUsers7d: activeRows.length, bannedUsers, groups, openReports, goals };
  }

  // ───────────────────────── users

  private userInclude = {
    stats: true,
    _count: { select: { goals: { where: { status: 'ACTIVE' as const, deletedAt: null } }, deviceTokens: true } },
  } satisfies Prisma.UserInclude;

  private toListItem(u: UserRow): AdminUserListItemDto {
    return {
      id: u.id,
      email: u.email,
      username: u.username,
      avatar: u.avatar,
      role: u.role as UserRole,
      level: u.stats?.level ?? 1,
      xp: u.stats?.xp ?? 0,
      createdAt: u.createdAt.toISOString(),
      bannedAt: u.bannedAt?.toISOString() ?? null,
      deletedAt: u.deletedAt?.toISOString() ?? null,
      onboardingCompleted: u.onboardingCompleted,
      activeGoals: u._count.goals,
      devices: u._count.deviceTokens,
    };
  }

  async listUsers(q?: string, page = 1): Promise<AdminUserListItemDto[]> {
    const term = q?.trim();
    const where: Prisma.UserWhereInput = term
      ? {
          OR: [
            { email: { contains: term, mode: 'insensitive' } },
            { username: { contains: term, mode: 'insensitive' } },
            { id: term },
          ],
        }
      : {};
    const rows = await this.prisma.user.findMany({ where, include: this.userInclude, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
    return rows.map((u) => this.toListItem(u));
  }

  private async loadUser(id: string): Promise<UserRow> {
    const u = await this.prisma.user.findUnique({ where: { id }, include: this.userInclude });
    if (!u) throw notFound('USER_NOT_FOUND', 'User not found');
    return u;
  }

  async getUser(id: string): Promise<AdminUserDetailDto> {
    const u = await this.loadUser(id);
    const [settings, memberships, openReportsAgainst] = await Promise.all([
      u.deletedAt ? Promise.resolve(null) : this.users.getMe(id).then((m) => m.settings).catch(() => null),
      this.prisma.groupMember.findMany({ where: { userId: id, leftAt: null }, include: { group: { select: { id: true, name: true } } } }),
      this.prisma.contentReport.count({ where: { status: 'OPEN', targetType: 'USER', targetId: id } }),
    ]);
    const age = currentAge(u.declaredAge, u.declaredAgeAt, new Date());
    return {
      ...this.toListItem(u),
      bannedReason: u.bannedReason,
      settings,
      legendaryPraiseAt: u.stats?.legendaryPraiseAt?.toISOString() ?? null,
      groups: memberships.map((m) => ({ id: m.group.id, name: m.group.name, role: m.role })),
      openReportsAgainst,
      age,
      isMinor: isMinorAge(age),
      gender: (u.gender as Gender | null) ?? null,
    };
  }

  async createUser(adminId: string, body: AdminCreateUserBody): Promise<{ user: AdminUserDetailDto; temporaryPassword: string | null }> {
    const email = body.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({ where: { OR: [{ email }, { username: body.username }] } });
    if (existing) throw existing.email === email ? conflict('EMAIL_TAKEN', 'Email is already registered') : conflict('USERNAME_TAKEN', 'Username is already taken');
    const temp = body.password ? null : temporaryPassword();
    const passwordHash = await bcrypt.hash(body.password ?? (temp as string), BCRYPT_ROUNDS);
    let id: string;
    try {
      id = await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({ data: { email, username: body.username, passwordHash } });
        await tx.userSettings.create({ data: { userId: user.id } });
        await tx.userStats.create({ data: { userId: user.id } });
        return user.id;
      });
    } catch (e) {
      if (isUniqueViolation(e)) throw conflict('CONFLICT', 'Email or username already taken');
      throw e;
    }
    await this.audit(adminId, 'USER_CREATE', 'USER', id, { email, username: body.username });
    return { user: await this.getUser(id), temporaryPassword: temp };
  }

  async resetPassword(adminId: string, id: string): Promise<AdminPasswordResetResultDto> {
    await this.loadUser(id);
    const temp = temporaryPassword();
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { passwordHash: await bcrypt.hash(temp, BCRYPT_ROUNDS) } }),
      this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit(adminId, 'USER_PASSWORD_RESET', 'USER', id);
    return { temporaryPassword: temp };
  }

  /** Sends the user the same 6-digit reset code as "Nie pamiętam hasła" in the app. Password is unchanged until they use it. */
  async sendPasswordResetEmail(adminId: string, id: string): Promise<AdminPasswordResetEmailResultDto> {
    const sentTo = await this.passwordReset.sendForUser(id);
    await this.audit(adminId, 'USER_PASSWORD_RESET_EMAIL', 'USER', id, { sentTo });
    return { sentTo };
  }

  async ban(adminId: string, id: string, reason?: string): Promise<AdminUserDetailDto> {
    if (id === adminId) throw badRequest('CANNOT_BAN_SELF', 'You cannot block your own account');
    await this.loadUser(id);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { bannedAt: new Date(), bannedReason: reason?.trim() || null } }),
      this.prisma.refreshToken.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit(adminId, 'USER_BAN', 'USER', id, { reason: reason ?? null });
    return this.getUser(id);
  }

  async unban(adminId: string, id: string): Promise<AdminUserDetailDto> {
    await this.loadUser(id);
    await this.prisma.user.update({ where: { id }, data: { bannedAt: null, bannedReason: null } });
    await this.audit(adminId, 'USER_UNBAN', 'USER', id);
    return this.getUser(id);
  }

  async setRole(adminId: string, id: string, role: UserRole): Promise<AdminUserDetailDto> {
    if (id === adminId && role !== 'ADMIN') throw badRequest('CANNOT_DEMOTE_SELF', 'You cannot remove your own admin role');
    await this.loadUser(id);
    await this.prisma.user.update({ where: { id }, data: { role } });
    await this.audit(adminId, 'USER_ROLE', 'USER', id, { role });
    return this.getUser(id);
  }

  async deleteUser(adminId: string, id: string): Promise<void> {
    if (id === adminId) throw badRequest('CANNOT_DELETE_SELF', 'Delete your own account from the app');
    const u = await this.loadUser(id);
    await this.users.deleteAccount(id);
    await this.audit(adminId, 'USER_DELETE', 'USER', id, { email: u.email, username: u.username });
  }

  // ───────────────────────── notifications & praise

  async notify(adminId: string, id: string, body: AdminNotifyBody): Promise<AdminNotifyResultDto> {
    const u = await this.loadUser(id);
    const devices = u._count.deviceTokens;
    let res: AdminNotifyResultDto;
    if (body.mode === 'AI') {
      const trigger = body.trigger ?? 'RANDOM_REMINDER';
      const sent = await this.notifications.sendAdminAiNotification(id, trigger);
      if (!sent) throw badRequest('NOTIFY_FAILED', 'Could not build the notification context for this user');
      res = { ...sent, devices };
    } else {
      if (!body.title || !body.body) throw badRequest('VALIDATION_FAILED', 'title and body are required for CUSTOM');
      const delivered = await this.push.sendToUser(id, body.title, body.body, { type: 'ADMIN_MESSAGE' });
      res = { title: body.title, body: body.body, delivered, devices, isFallback: false };
    }
    await this.audit(adminId, 'USER_NOTIFY', 'USER', id, { mode: body.mode, trigger: body.trigger ?? null, title: res.title, body: res.body, delivered: res.delivered });
    return res;
  }

  async sendLegendary(adminId: string, id: string): Promise<AdminLegendaryResultDto> {
    await this.loadUser(id);
    const praise = await this.gamification.grantLegendaryByAdmin(id);
    const delivered = await this.push.sendToUser(id, LEGENDARY_PUSH_TITLE, LEGENDARY_PUSH_BODY, { type: 'LEGENDARY_PRAISE' });
    await this.audit(adminId, 'USER_LEGENDARY_PRAISE', 'USER', id, { personality: praise.personality, delivered });
    return { personality: praise.personality, message: praise.message, delivered };
  }

  // ───────────────────────── goals

  async listGoals(userId: string): Promise<GoalDto[]> {
    await this.loadUser(userId);
    const goals = await this.prisma.goal.findMany({ where: { userId, deletedAt: null }, orderBy: { createdAt: 'desc' } });
    return this.goals.toDtos(userId, goals);
  }

  async getGoal(userId: string, goalId: string): Promise<AdminGoalDetailDto> {
    const goal = await this.goals.getOne(userId, goalId);
    const progress = await this.prisma.progressEntry.findMany({ where: { goalId }, orderBy: { occurredAt: 'desc' }, take: 100 });
    return {
      goal,
      recentProgress: progress.map((p) => ({
        id: p.id,
        kind: p.kind,
        value: p.value,
        checkpointId: p.checkpointId,
        occurredAt: p.occurredAt.toISOString(),
        revertedAt: p.revertedAt?.toISOString() ?? null,
      })),
    };
  }

  async updateGoal(adminId: string, userId: string, goalId: string, body: UpdateGoalBody): Promise<GoalDto> {
    const before = await this.goals.getOne(userId, goalId);
    const after = await this.goals.update(userId, goalId, body);
    await this.audit(adminId, 'GOAL_UPDATE', 'GOAL', goalId, { userId, changes: body as unknown as Record<string, unknown>, previousVersion: before.version });
    return after;
  }

  async deleteGoal(adminId: string, userId: string, goalId: string): Promise<void> {
    const before = await this.goals.getOne(userId, goalId);
    await this.goals.remove(userId, goalId);
    await this.audit(adminId, 'GOAL_DELETE', 'GOAL', goalId, { userId, title: before.title });
  }

  // ───────────────────────── groups & reports

  async listGroups(q?: string, page = 1): Promise<AdminGroupListItemDto[]> {
    const term = q?.trim();
    const groups = await this.prisma.group.findMany({
      where: term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { id: term }, { inviteCode: term }] } : {},
      include: {
        _count: { select: { members: { where: { leftAt: null } } } },
        reports: { orderBy: { periodStart: 'desc' }, take: 1, select: { id: true, periodStart: true, status: true, publishedAt: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });
    const owners = await this.usernames(groups.map((g) => g.ownerId));
    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      ownerId: g.ownerId,
      ownerUsername: owners.get(g.ownerId) ?? null,
      members: g._count.members,
      createdAt: g.createdAt.toISOString(),
      lastReport: g.reports[0]
        ? {
            id: g.reports[0].id,
            periodStart: g.reports[0].periodStart.toISOString().slice(0, 10),
            status: g.reports[0].status,
            publishedAt: g.reports[0].publishedAt?.toISOString() ?? null,
          }
        : null,
    }));
  }

  /**
   * Generate (or regenerate) the weekly roast report of a group right now. Default week = the current
   * one so far, so it works with fresh test data. An existing report of that week is reset and rebuilt.
   */
  async generateReport(adminId: string, groupId: string, weekStart?: string): Promise<AdminGenerateReportResultDto> {
    const group = await this.prisma.group.findUnique({ where: { id: groupId } });
    if (!group) throw notFound('GROUP_NOT_FOUND', 'Group not found');
    const start = weekStart ?? currentWeekStart(new Date(), group.timezone);
    if (weekdayOf(start) !== 1) throw badRequest('WEEK_START_NOT_MONDAY', 'weekStart must be a Monday');
    await this.reports.ensureReport(groupId, start);
    const report = await this.prisma.weeklyReport.findUnique({ where: { groupId_periodStart: { groupId, periodStart: dayKeyToDate(start) } } });
    if (!report) throw notFound('REPORT_NOT_FOUND', 'Report row could not be created');
    // admin run: always allowed – reset attempts/lock and status so the generator can claim it
    await this.prisma.weeklyReport.update({ where: { id: report.id }, data: { status: 'PENDING', attempts: 0, lockedUntil: null } });
    const result = await this.reports.runReport(report.id);
    const after = await this.prisma.weeklyReport.findUnique({ where: { id: report.id }, select: { status: true } });
    await this.audit(adminId, 'GROUP_REPORT_GENERATE', 'GROUP', groupId, { reportId: report.id, weekStart: start, result });
    return { reportId: report.id, weekStart: start, result, status: after?.status ?? 'DELETED' };
  }

  // ───────────────────────── moderation

  async listReports(status: ContentReportStatus | 'ALL' = 'OPEN', page = 1): Promise<AdminContentReportDto[]> {
    const rows = await this.prisma.contentReport.findMany({
      where: status === 'ALL' ? {} : { status },
      orderBy: { createdAt: status === 'OPEN' ? 'asc' : 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    });
    const out: AdminContentReportDto[] = [];
    for (const r of rows) out.push(await this.reportDto(r));
    return out;
  }

  private async reportTarget(type: ContentReportTarget, id: string): Promise<{ subjectId: string | null; content: string | null; meta: AdminContentReportDto['contentMeta'] }> {
    switch (type) {
      case 'AI_MESSAGE': {
        const m = await this.prisma.aiMessage.findUnique({ where: { id } });
        if (!m) return { subjectId: null, content: null, meta: { deleted: true } };
        return { subjectId: m.userId, content: m.content, meta: { kind: m.kind, trigger: m.trigger, personality: m.personality, roastLevel: m.roastLevel, isFallback: m.isFallback, model: m.model } };
      }
      case 'TAUNT': {
        const t = await this.prisma.taunt.findUnique({ where: { id } });
        if (!t) return { subjectId: null, content: null, meta: { deleted: true } };
        const names = await this.usernames([t.toId]);
        return { subjectId: t.fromId, content: t.text, meta: { to: names.get(t.toId) ?? t.toId, aiGenerated: t.aiGenerated, groupId: t.groupId } };
      }
      case 'WEEKLY_REPORT': {
        const w = await this.prisma.weeklyReport.findUnique({ where: { id }, include: { group: { select: { name: true } } } });
        if (!w) return { subjectId: null, content: null, meta: { deleted: true } };
        const c = (w.content ?? {}) as { intro?: string; summary?: string; sections?: { heading?: string; body?: string }[] };
        const text = [c.intro, ...(c.sections ?? []).map((s) => `${s.heading ?? ''}: ${s.body ?? ''}`), c.summary].filter(Boolean).join('\n\n');
        return { subjectId: null, content: text || null, meta: { group: w.group?.name ?? null, status: w.status, periodStart: w.periodStart.toISOString().slice(0, 10) } };
      }
      case 'USER': {
        const u = await this.prisma.user.findUnique({ where: { id }, select: { id: true, username: true, avatar: true, bannedAt: true } });
        if (!u) return { subjectId: null, content: null, meta: { deleted: true } };
        return { subjectId: u.id, content: `${u.username}${u.avatar ? ` (awatar: ${u.avatar})` : ''}`, meta: { banned: !!u.bannedAt } };
      }
    }
    return { subjectId: null, content: null, meta: {} };
  }

  private async reportDto(r: Prisma.ContentReportGetPayload<object>): Promise<AdminContentReportDto> {
    const target = await this.reportTarget(r.targetType as ContentReportTarget, r.targetId);
    const names = await this.usernames([r.reporterId, target.subjectId]);
    return {
      id: r.id,
      targetType: r.targetType as ContentReportTarget,
      targetId: r.targetId,
      reason: r.reason,
      status: r.status as ContentReportStatus,
      createdAt: r.createdAt.toISOString(),
      reporter: names.has(r.reporterId) ? { id: r.reporterId, username: names.get(r.reporterId) as string } : null,
      subjectUser: target.subjectId && names.has(target.subjectId) ? { id: target.subjectId, username: names.get(target.subjectId) as string } : null,
      content: target.content,
      contentMeta: target.meta,
      resolution: r.resolution,
      resolvedAt: r.resolvedAt?.toISOString() ?? null,
    };
  }

  private async removeContent(type: ContentReportTarget, id: string): Promise<void> {
    switch (type) {
      case 'AI_MESSAGE':
        await this.prisma.aiMessage.deleteMany({ where: { id } });
        return;
      case 'TAUNT':
        await this.prisma.taunt.deleteMany({ where: { id } });
        return;
      case 'WEEKLY_REPORT':
        // hidden from members (they only see PUBLISHED); kept for audit
        await this.prisma.weeklyReport.updateMany({ where: { id }, data: { status: 'REMOVED' } });
        return;
      case 'USER':
        await this.prisma.user.updateMany({ where: { id }, data: { avatar: null } });
        return;
    }
  }

  async resolveReport(adminId: string, reportId: string, body: AdminResolveReportBody): Promise<AdminContentReportDto> {
    const r = await this.prisma.contentReport.findUnique({ where: { id: reportId } });
    if (!r) throw notFound('CONTENT_REPORT_NOT_FOUND', 'Report not found');
    const type = r.targetType as ContentReportTarget;
    const target = await this.reportTarget(type, r.targetId);

    switch (body.action) {
      case 'DISMISS':
        break;
      case 'REMOVE_CONTENT':
        await this.removeContent(type, r.targetId);
        break;
      case 'WARN_USER':
        if (!target.subjectId) throw badRequest('NO_SUBJECT_USER', 'This content has no author to warn');
        await this.push.sendToUser(target.subjectId, WARN_TITLE, body.note?.trim() || DEFAULT_WARN_BODY, { type: 'MODERATION_WARNING' });
        break;
      case 'BAN_USER':
        if (!target.subjectId) throw badRequest('NO_SUBJECT_USER', 'This content has no author to block');
        await this.ban(adminId, target.subjectId, body.note ?? `Zgłoszenie ${reportId}`);
        break;
    }

    const status: ContentReportStatus = body.action === 'DISMISS' ? 'DISMISSED' : 'ACTIONED';
    const resolution = body.note?.trim() ? `${body.action}: ${body.note.trim()}` : body.action;
    // the same content reported by several people is resolved together
    await this.prisma.contentReport.updateMany({
      where: { targetType: r.targetType, targetId: r.targetId, status: 'OPEN' },
      data: { status, resolution, resolvedAt: new Date(), resolvedBy: adminId },
    });
    await this.audit(adminId, `REPORT_${body.action}`, r.targetType, r.targetId, { reportId, subjectUserId: target.subjectId, note: body.note ?? null });
    const updated = await this.prisma.contentReport.findUnique({ where: { id: reportId } });
    return this.reportDto(updated ?? r);
  }
}
