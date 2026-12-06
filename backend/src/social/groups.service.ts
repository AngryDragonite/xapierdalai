import { randomInt } from 'crypto';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import type { GroupDto } from '../shared';
import { SocialGraphService } from './social-graph.service';
import { SocialDataService } from './social-data.service';
import { filterGoalsForViewer, filterScreenTimeForViewer } from './privacy';
import type { SharedGoalsView, SharedScreenTimeView } from './privacy';
import { badRequest, conflict, notFound } from './errors';
import { addDays, localDateKey } from './time';
import {
  DEFAULT_TIMEZONE,
  INVITE_CODE_ALPHABET,
  PROVISIONAL_DELETE_EMPTY_GROUPS,
  PROVISIONAL_INVITE_CODE_LENGTH,
  PROVISIONAL_MAX_GROUP_MEMBERS,
  PROVISIONAL_MAX_GROUP_NAME_LENGTH,
  PROVISIONAL_MAX_GROUPS_PER_USER,
  PROVISIONAL_TRANSFER_OWNERSHIP_TO_OLDEST_MEMBER,
} from './social.config';

export function generateInviteCode(length = PROVISIONAL_INVITE_CODE_LENGTH): string {
  let s = '';
  for (let i = 0; i < length; i++) s += INVITE_CODE_ALPHABET[randomInt(INVITE_CODE_ALPHABET.length)];
  return s;
}

export function normalizeInviteCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}

/** Groups (spec §15). Leaving sets leftAt (history kept, rankings use membership intervals). */
@Injectable()
export class GroupsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly graph: SocialGraphService,
    private readonly data: SocialDataService,
  ) {}

  async list(me: string): Promise<GroupDto[]> {
    const mine = await this.prisma.groupMember.findMany({ where: { userId: me, leftAt: null }, orderBy: { joinedAt: 'asc' } });
    return Promise.all(mine.map((m) => this.toDto(m.groupId, me)));
  }

  async get(me: string, groupId: string): Promise<GroupDto> {
    await this.requireActiveMember(groupId, me);
    return this.toDto(groupId, me);
  }

  async create(me: string, name: unknown): Promise<GroupDto> {
    if (typeof name !== 'string' || !name.trim()) throw badRequest('name is required');
    if (name.trim().length > PROVISIONAL_MAX_GROUP_NAME_LENGTH) throw badRequest(`name longer than ${PROVISIONAL_MAX_GROUP_NAME_LENGTH}`);
    await this.assertGroupLimit(me);
    const settings = await this.data.settings([me]);
    const tz = settings.get(me)?.timezone ?? DEFAULT_TIMEZONE;
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const group = await this.prisma.group.create({
          data: { name: name.trim(), ownerId: me, inviteCode: generateInviteCode(), timezone: tz, members: { create: { userId: me, role: 'OWNER' } } },
        });
        return this.toDto(group.id, me);
      } catch (e) {
        if ((e as { code?: string }).code === 'P2002') continue; // invite code collision → retry
        throw e;
      }
    }
    throw conflict('Could not generate a unique invite code');
  }

  async join(me: string, inviteCode: unknown): Promise<GroupDto> {
    if (typeof inviteCode !== 'string' || !inviteCode.trim()) throw badRequest('inviteCode is required');
    const group = await this.prisma.group.findUnique({ where: { inviteCode: normalizeInviteCode(inviteCode) } });
    if (!group) throw notFound('GROUP_NOT_FOUND', 'Invalid invite code');
    const existing = await this.prisma.groupMember.findUnique({ where: { groupId_userId: { groupId: group.id, userId: me } } });
    if (existing && !existing.leftAt) return this.toDto(group.id, me); // idempotent
    await this.assertGroupLimit(me);
    const count = await this.prisma.groupMember.count({ where: { groupId: group.id, leftAt: null } });
    if (count >= PROVISIONAL_MAX_GROUP_MEMBERS) throw conflict('Group is full', 'GROUP_FULL');
    if (existing) {
      // Rejoin: one membership row per (group,user) in the schema → the interval restarts now.
      // Earlier participation of closed weeks survives in RankingSnapshot. See docs/requests/backend-social.md.
      await this.prisma.groupMember.update({ where: { groupId_userId: { groupId: group.id, userId: me } }, data: { joinedAt: new Date(), leftAt: null, muted: false, role: 'MEMBER' } });
    } else {
      await this.prisma.groupMember.create({ data: { groupId: group.id, userId: me } });
    }
    return this.toDto(group.id, me);
  }

  /**
   * Leave: membership kept with leftAt. Owner leaving → TODO(spec §15 admins): provisional transfer to the
   * oldest active member; group with no active members → deleted (provisional).
   */
  async leave(me: string, groupId: string): Promise<void> {
    const m = await this.requireActiveMember(groupId, me);
    await this.prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: me } }, data: { leftAt: new Date(), role: 'MEMBER' } });
    if (m.role !== 'OWNER') return;
    const next = await this.prisma.groupMember.findFirst({ where: { groupId, leftAt: null }, orderBy: { joinedAt: 'asc' } });
    if (next && PROVISIONAL_TRANSFER_OWNERSHIP_TO_OLDEST_MEMBER) {
      await this.prisma.$transaction([
        this.prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: next.userId } }, data: { role: 'OWNER' } }),
        this.prisma.group.update({ where: { id: groupId }, data: { ownerId: next.userId } }),
      ]);
    } else if (!next && PROVISIONAL_DELETE_EMPTY_GROUPS) {
      await this.prisma.group.delete({ where: { id: groupId } });
    }
  }

  async setMembership(me: string, groupId: string, body: { muted?: unknown }): Promise<GroupDto> {
    await this.requireActiveMember(groupId, me);
    if (body.muted !== undefined) {
      if (typeof body.muted !== 'boolean') throw badRequest('muted must be boolean');
      await this.prisma.groupMember.update({ where: { groupId_userId: { groupId, userId: me } }, data: { muted: body.muted } });
    }
    return this.toDto(groupId, me);
  }

  /** Shared goals of a member, privacy-filtered. */
  async memberGoals(me: string, groupId: string, userId: string): Promise<{ userId: string } & SharedGoalsView> {
    const rel = await this.requireMemberView(me, groupId, userId);
    const tz = (await this.data.settings([userId])).get(userId)!.timezone;
    const goals = await this.data.currentGoalsForPrivacy(userId, tz);
    return { userId, ...filterGoalsForViewer(goals, rel) };
  }

  /** Shared screen time of a member for the last 7 local days, privacy-filtered (with completeness). */
  async memberScreenTime(me: string, groupId: string, userId: string): Promise<{ userId: string; from: string; to: string } & SharedScreenTimeView> {
    const rel = await this.requireMemberView(me, groupId, userId);
    const s = (await this.data.settings([userId])).get(userId)!;
    const to = localDateKey(new Date(), s.timezone);
    const from = addDays(to, -6);
    if (!rel.isSelf && s.screenTimeVisibility === 'PRIVATE') return { userId, from, to, status: 'NOT_SHARED' };
    const st = (await this.data.screenTime([userId], from, to)).get(userId)!;
    // tracking off → every day reports NO_PERMISSION/MISSING via completeness; never pretend 0 = good
    return { userId, from, to, ...filterScreenTimeForViewer(s.screenTimeVisibility, st.days, rel) };
  }

  // ───────────── helpers

  async requireActiveMember(groupId: string, userId: string) {
    const m = await this.prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
    if (!m || m.leftAt) throw notFound('GROUP_NOT_FOUND', 'Group not found');
    return m;
  }

  private async requireMemberView(me: string, groupId: string, userId: string) {
    await this.requireActiveMember(groupId, me);
    const target = await this.prisma.groupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
    if (!target || target.leftAt) throw notFound('MEMBER_NOT_FOUND', 'Member not found');
    const rel = await this.graph.relation(me, userId);
    if (rel.blocked) throw notFound('MEMBER_NOT_FOUND', 'Member not found');
    return rel;
  }

  private async assertGroupLimit(me: string) {
    const n = await this.prisma.groupMember.count({ where: { userId: me, leftAt: null } });
    if (n >= PROVISIONAL_MAX_GROUPS_PER_USER) throw conflict(`Group limit reached (${PROVISIONAL_MAX_GROUPS_PER_USER})`, 'GROUP_LIMIT_REACHED');
  }

  async toDto(groupId: string, me: string): Promise<GroupDto> {
    const group = await this.prisma.group.findUnique({ where: { id: groupId }, include: { members: { where: { leftAt: null }, orderBy: { joinedAt: 'asc' } } } });
    if (!group) throw notFound('GROUP_NOT_FOUND', 'Group not found');
    const ids = group.members.map((m) => m.userId);
    const [users, settings] = await Promise.all([this.graph.publicUsers(ids, groupId), this.data.settings(ids)]);
    return {
      id: group.id,
      name: group.name,
      inviteCode: group.inviteCode,
      ownerId: group.ownerId,
      members: group.members.map((m) => ({
        ...users.get(m.userId)!,
        role: m.role === 'OWNER' ? 'OWNER' : 'MEMBER',
        roastOptIn: settings.get(m.userId)!.groupRoastOptIn,
      })),
      muted: group.members.find((m) => m.userId === me)?.muted ?? false,
    };
  }
}
