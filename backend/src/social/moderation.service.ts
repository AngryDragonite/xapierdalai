import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import type { ContentReportTarget } from '../shared';
import { badRequest, notFound } from './errors';
import { MAX_REPORT_REASON_LENGTH } from './social.config';

const TARGETS: ContentReportTarget[] = ['AI_MESSAGE', 'TAUNT', 'WEEKLY_REPORT', 'USER'];

/**
 * Content reports (spec §21). Only stores reports (status OPEN).
 * TODO(spec §21): moderation workflow (review queue, actions, notifying reporter, retention) undecided.
 */
@Injectable()
export class ModerationService {
  constructor(private readonly prisma: PrismaService) {}

  async report(me: string, body: { targetType?: unknown; targetId?: unknown; reason?: unknown }): Promise<void> {
    const targetType = body.targetType as ContentReportTarget;
    if (!TARGETS.includes(targetType)) throw badRequest('Invalid targetType');
    if (typeof body.targetId !== 'string' || !body.targetId) throw badRequest('targetId is required');
    if (typeof body.reason !== 'string' || !body.reason.trim()) throw badRequest('reason is required');
    const reason = body.reason.trim().slice(0, MAX_REPORT_REASON_LENGTH);
    const targetId = body.targetId;

    if (!(await this.canSee(me, targetType, targetId))) throw notFound('TARGET_NOT_FOUND', 'Reported content not found');

    // repeated report of the same thing by the same user → no duplicate row
    const dup = await this.prisma.contentReport.findFirst({ where: { reporterId: me, targetType, targetId, status: 'OPEN' } });
    if (dup) return;
    await this.prisma.contentReport.create({ data: { reporterId: me, targetType, targetId, reason } });
  }

  /** The reporter must be able to see the target (no reporting by guessing ids). */
  async canSee(me: string, type: ContentReportTarget, id: string): Promise<boolean> {
    switch (type) {
      case 'AI_MESSAGE': {
        const m = await this.prisma.aiMessage.findUnique({ where: { id }, select: { userId: true } });
        return !!m && m.userId === me;
      }
      case 'TAUNT': {
        const t = await this.prisma.taunt.findUnique({ where: { id }, select: { fromId: true, toId: true } });
        return !!t && (t.toId === me || t.fromId === me);
      }
      case 'WEEKLY_REPORT': {
        const r = await this.prisma.weeklyReport.findUnique({ where: { id }, select: { groupId: true, userId: true } });
        if (!r) return false;
        if (r.userId === me) return true;
        if (!r.groupId) return false;
        // former members may still report reports from their time in the group
        const m = await this.prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: r.groupId, userId: me } } });
        return !!m;
      }
      case 'USER': {
        if (id === me) return false;
        const u = await this.prisma.user.findUnique({ where: { id }, select: { id: true } });
        if (!u) return false;
        const [friendship, block, taunt, myGroups] = await Promise.all([
          this.prisma.friendship.count({ where: { OR: [{ requesterId: me, addresseeId: id }, { requesterId: id, addresseeId: me }] } }),
          this.prisma.block.count({ where: { blockerId: me, blockedId: id } }),
          this.prisma.taunt.count({ where: { OR: [{ fromId: id, toId: me }, { fromId: me, toId: id }] } }),
          this.prisma.groupMember.findMany({ where: { userId: me }, select: { groupId: true } }),
        ]);
        if (friendship || block || taunt) return true;
        if (!myGroups.length) return false;
        const shared = await this.prisma.groupMember.count({ where: { userId: id, groupId: { in: myGroups.map((g) => g.groupId) } } });
        return shared > 0;
      }
    }
    return false;
  }
}
