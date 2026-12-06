import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import type { FriendDto, FriendshipStatus } from '../shared';
import { SocialGraphService } from './social-graph.service';
import { badRequest, notFound } from './errors';

/**
 * Friends & blocks (spec §15). TODO(spec §15): friend rules (limits, request expiry) undecided – none enforced.
 * A block hides both users from each other everywhere (feed, friend list, taunts, reactions, member views)
 * and removes the friendship. They still appear in shared GROUP rankings/member lists (group data is the
 * group's), but cannot interact.
 */
@Injectable()
export class FriendsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly graph: SocialGraphService,
  ) {}

  async list(me: string): Promise<FriendDto[]> {
    const [rows, blocked] = await Promise.all([
      this.prisma.friendship.findMany({ where: { OR: [{ requesterId: me }, { addresseeId: me }] }, orderBy: { createdAt: 'desc' } }),
      this.graph.blockedIds(me),
    ]);
    const visible = rows.filter((r) => !blocked.has(r.requesterId === me ? r.addresseeId : r.requesterId));
    const users = await this.graph.publicUsers(visible.map((r) => (r.requesterId === me ? r.addresseeId : r.requesterId)));
    return visible.map((r) => {
      const other = r.requesterId === me ? r.addresseeId : r.requesterId;
      const status: FriendshipStatus = r.accepted ? 'FRIENDS' : r.requesterId === me ? 'PENDING_OUT' : 'PENDING_IN';
      return { user: users.get(other)!, status };
    });
  }

  async request(me: string, username: unknown): Promise<FriendDto> {
    if (typeof username !== 'string' || !username.trim()) throw badRequest('username is required');
    const target = await this.prisma.user.findFirst({ where: { username: username.trim(), deletedAt: null }, select: { id: true } });
    // blocked (either direction) → indistinguishable from "not found"
    if (!target || (target.id !== me && (await this.graph.isBlockedEither(me, target.id)))) throw notFound('USER_NOT_FOUND', 'User not found');
    if (target.id === me) throw badRequest('Cannot befriend yourself', 'CANNOT_FRIEND_SELF');

    const existing = await this.prisma.friendship.findFirst({
      where: { OR: [{ requesterId: me, addresseeId: target.id }, { requesterId: target.id, addresseeId: me }] },
    });
    if (existing) {
      // mutual request → accept
      if (!existing.accepted && existing.requesterId === target.id) return this.accept(me, target.id);
      return this.dto(me, target.id, existing.accepted ? 'FRIENDS' : 'PENDING_OUT');
    }
    await this.prisma.friendship.create({ data: { requesterId: me, addresseeId: target.id } });
    return this.dto(me, target.id, 'PENDING_OUT');
  }

  async accept(me: string, requesterId: string): Promise<FriendDto> {
    const row = await this.prisma.friendship.findUnique({ where: { requesterId_addresseeId: { requesterId, addresseeId: me } } });
    if (!row || (await this.graph.isBlockedEither(me, requesterId))) throw notFound('FRIEND_REQUEST_NOT_FOUND', 'Friend request not found');
    if (!row.accepted) {
      await this.prisma.friendship.update({ where: { requesterId_addresseeId: { requesterId, addresseeId: me } }, data: { accepted: true, acceptedAt: new Date() } });
    }
    return this.dto(me, requesterId, 'FRIENDS');
  }

  /** Removes a friendship, cancels an outgoing or declines an incoming request. Idempotent. */
  async remove(me: string, other: string): Promise<void> {
    await this.prisma.friendship.deleteMany({
      where: { OR: [{ requesterId: me, addresseeId: other }, { requesterId: other, addresseeId: me }] },
    });
  }

  async block(me: string, other: string): Promise<void> {
    if (me === other) throw badRequest('Cannot block yourself', 'CANNOT_BLOCK_SELF');
    const exists = await this.prisma.user.count({ where: { id: other } });
    if (!exists) throw notFound('USER_NOT_FOUND', 'User not found');
    await this.prisma.$transaction([
      this.prisma.block.upsert({ where: { blockerId_blockedId: { blockerId: me, blockedId: other } }, create: { blockerId: me, blockedId: other }, update: {} }),
      this.prisma.friendship.deleteMany({ where: { OR: [{ requesterId: me, addresseeId: other }, { requesterId: other, addresseeId: me }] } }),
    ]);
  }

  /** Unblock does NOT restore the friendship. Idempotent. */
  async unblock(me: string, other: string): Promise<void> {
    await this.prisma.block.deleteMany({ where: { blockerId: me, blockedId: other } });
  }

  private async dto(_me: string, other: string, status: FriendshipStatus): Promise<FriendDto> {
    return { user: await this.graph.publicUser(other), status };
  }
}
