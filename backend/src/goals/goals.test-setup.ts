/* TEST-ONLY wiring of goals services on top of the in-memory fake Prisma. */
import { clock } from '../common/clock';
import { createFakePrisma } from '../common/testing/fake-prisma';
import { contractStubs } from '../common/testing/stubs';
import { CyclesService } from './cycles.service';
import { GoalsService } from './goals.service';
import { ProgressService } from './progress.service';

export async function setupGoals(tz = 'Europe/Warsaw') {
  const prisma = createFakePrisma();
  const stubs = contractStubs();
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const cycles = new CyclesService(prisma as any, stubs.gamification as any, stubs.notifications as any);
  const goals = new GoalsService(prisma as any, cycles, stubs.gamification as any);
  const progress = new ProgressService(prisma as any, goals, cycles, stubs.gamification as any, stubs.notifications as any, stubs.activity as any);
  /* eslint-enable @typescript-eslint/no-explicit-any */
  const user = await prisma.user.create({ data: { email: 'a@b.c', username: 'tester', passwordHash: 'x' } });
  await prisma.userSettings.create({ data: { userId: user.id, timezone: tz } });
  return { prisma, stubs, cycles, goals, progress, userId: user.id as string };
}

export function setNow(iso: string) {
  clock.now = () => new Date(iso);
}

let n = 0;
export const op = (id?: string, ts?: string) => ({ clientOpId: id ?? `op-${++n}-${Date.now()}`, clientTimestamp: ts ?? clock.now().toISOString() });
