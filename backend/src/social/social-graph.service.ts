import { Injectable, Inject, forwardRef } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { GamificationService } from '../gamification/gamification.service';
import { WEEKLY_TITLE_LABELS } from '../shared';
import type { PublicUserDto, WeeklyTitleCode } from '../shared';
import type { Relation } from './privacy';
import { PROVISIONAL_WEEKLY_TITLE_DISPLAY_MS } from './social.config';

/** Relationship lookups shared by all social services (friends, blocks, group co-membership). */
@Injectable()
export class SocialGraphService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(forwardRef(() => GamificationService)) private readonly gamification: GamificationService,
  ) {}

  /** Users blocked by `userId` or blocking `userId`. */
  async blockedIds(userId: string): Promise<Set<string>> {
    const rows = await this.prisma.block.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] } });
    return new Set(rows.map((r) => (r.blockerId === userId ? r.blockedId : r.blockerId)));
  }

  async isBlockedEither(a: string, b: string): Promise<boolean> {
    const n = await this.prisma.block.count({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] } });
    return n > 0;
  }

  async areFriends(a: string, b: string): Promise<boolean> {
    const n = await this.prisma.friendship.count({
      where: { accepted: true, OR: [{ requesterId: a, addresseeId: b }, { requesterId: b, addresseeId: a }] },
    });
    return n > 0;
  }

  async friendIds(userId: string): Promise<string[]> {
    const rows = await this.prisma.friendship.findMany({ where: { accepted: true, OR: [{ requesterId: userId }, { addresseeId: userId }] } });
    return rows.map((r) => (r.requesterId === userId ? r.addresseeId : r.requesterId));
  }

  /** Group ids where both users are ACTIVE members. */
  async sharedActiveGroupIds(a: string, b: string): Promise<string[]> {
    const rows = await this.prisma.groupMember.findMany({ where: { userId: { in: [a, b] }, leftAt: null } });
    const ga = new Set(rows.filter((r) => r.userId === a).map((r) => r.groupId));
    return [...new Set(rows.filter((r) => r.userId === b && ga.has(r.groupId)).map((r) => r.groupId))];
  }

  async relation(viewerId: string, targetId: string): Promise<Relation> {
    if (viewerId === targetId) return { isSelf: true, isFriend: false, sharesGroup: false, blocked: false };
    const [blocked, isFriend, groups] = await Promise.all([this.isBlockedEither(viewerId, targetId), this.areFriends(viewerId, targetId), this.sharedActiveGroupIds(viewerId, targetId)]);
    return { isSelf: false, isFriend, sharesGroup: groups.length > 0, blocked };
  }

  /** Active co-members of the user's active groups. excludeMuted → skip groups the user muted. */
  async coMemberIds(userId: string, excludeMuted: boolean): Promise<string[]> {
    const mine = await this.prisma.groupMember.findMany({ where: { userId, leftAt: null, ...(excludeMuted ? { muted: false } : {}) } });
    if (!mine.length) return [];
    const rows = await this.prisma.groupMember.findMany({ where: { groupId: { in: mine.map((m) => m.groupId) }, leftAt: null } });
    return [...new Set(rows.map((r) => r.userId).filter((id) => id !== userId))];
  }

  /**
   * PublicUserDto for many users. weeklyTitle only in a group context (latest title of that group within
   * the display window) – outside a group we don't reveal titles from groups the viewer may not be in.
   */
  async publicUsers(ids: string[], groupId?: string): Promise<Map<string, PublicUserDto>> {
    const unique = [...new Set(ids)];
    const out = new Map<string, PublicUserDto>();
    if (!unique.length) return out;
    const users = await this.prisma.user.findMany({ where: { id: { in: unique } }, select: { id: true, username: true, avatar: true } });
    const titles = groupId
      ? await this.prisma.weeklyTitle.findMany({
          where: { groupId, userId: { in: unique }, createdAt: { gte: new Date(Date.now() - PROVISIONAL_WEEKLY_TITLE_DISPLAY_MS) } },
          orderBy: { createdAt: 'desc' },
        })
      : [];
    const stats = await Promise.all(users.map((u) => this.gamification.getProfileStats(u.id).catch(() => null)));
    users.forEach((u, i) => {
      const t = titles.find((x) => x.userId === u.id);
      out.set(u.id, {
        id: u.id,
        username: u.username,
        avatar: u.avatar,
        level: stats[i]?.level ?? 1,
        rank: stats[i]?.rank ?? this.gamification.rankForLevel(1),
        weeklyTitle: t ? (WEEKLY_TITLE_LABELS[t.code as WeeklyTitleCode] ?? null) : null,
      });
    });
    // deleted / unknown users still render as placeholders (history kept)
    for (const id of unique) {
      if (!out.has(id)) out.set(id, { id, username: 'usunięty użytkownik', avatar: null, level: 1, rank: '', weeklyTitle: null });
    }
    return out;
  }

  async publicUser(id: string, groupId?: string): Promise<PublicUserDto> {
    return (await this.publicUsers([id], groupId)).get(id)!;
  }
}
