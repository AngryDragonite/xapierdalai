import { LlmCallError, type LlmProvider } from '../ai/providers/llm-provider';
import { LlmRegistry } from '../ai/providers/llm-registry';
import { dueReportWeekStart, ReportGeneratorService } from './report-generator.service';
import { parseReportJson, validateReport } from './report-validator';
import { toShareableMember } from './privacy';
import { member } from './report-fixtures.helper-spec';

type Row = Record<string, unknown>;

/** Minimal Prisma `where` matcher for the in-memory fake (eq, null, in, lt, gte, OR). */
function matches(row: Row, where: Row): boolean {
  return Object.entries(where).every(([k, cond]) => {
    if (k === 'OR') return (cond as Row[]).some((c) => matches(row, c));
    if (k === 'AND') return (cond as Row[]).every((c) => matches(row, c));
    const v = row[k];
    if (cond === null) return v === null || v === undefined;
    if (cond instanceof Date) return v instanceof Date && v.getTime() === cond.getTime();
    if (typeof cond === 'object') {
      const c = cond as { in?: unknown[]; lt?: number | Date; gte?: number | Date; not?: unknown };
      if (c.in && !c.in.includes(v)) return false;
      if (c.lt !== undefined && !(v !== null && v !== undefined && (v as number) < (c.lt as number))) return false;
      if (c.gte !== undefined && !(v !== null && v !== undefined && (v as number) >= (c.gte as number))) return false;
      if ('not' in c && v === c.not) return false;
      return true;
    }
    return v === cond;
  });
}

const VALID = JSON.stringify({
  intro: 'ŻOŁNIERZE! Kolejny tydzień na froncie.',
  sections: [
    { userId: 'u1', heading: 'Szeregowy u1', body: 'Bieganie na poziomie 66%. Instagram dalej okupuje teren.' },
    { userId: 'u2', heading: 'Szeregowy u2', body: 'Brak danych o czasie ekranowym. Wywiad milczy.' },
  ],
  summary: 'Spocznij. Na chwilę.',
});

function setup(llmText: () => Promise<string>) {
  const report: Row = { id: 'r1', groupId: 'g1', status: 'PENDING', attempts: 0, lockedUntil: null, periodStart: new Date('2026-11-30T00:00:00Z'), periodEnd: new Date('2026-12-06T00:00:00Z') };
  const titles: Row[] = [];
  const prisma: Record<string, unknown> = {
    weeklyReport: {
      updateMany: jest.fn(async ({ where, data }: { where: Row; data: Row }) => {
        if (!matches(report, where)) return { count: 0 };
        for (const [k, v] of Object.entries(data)) {
          report[k] = v && typeof v === 'object' && 'increment' in (v as Row) ? (report[k] as number) + ((v as { increment: number }).increment) : v;
        }
        return { count: 1 };
      }),
      findUnique: jest.fn(async () => ({ ...report, group: { id: 'g1', name: 'Ekipa', ownerId: 'u1', timezone: 'Europe/Warsaw' } })),
      findMany: jest.fn().mockResolvedValue([]),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    groupMember: {
      findMany: jest.fn().mockResolvedValue([
        { userId: 'u1', muted: false },
        { userId: 'u2', muted: false },
        { userId: 'u3', muted: true },
      ]),
    },
    userSettings: { findUnique: jest.fn().mockResolvedValue({ personality: 'GENERAL' }) },
    weeklyTitle: { createMany: jest.fn(async ({ data }: { data: Row[] }) => titles.push(...data)) },
  };
  prisma.$transaction = jest.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma));

  const stats = {
    memberStats: jest.fn(async (userId: string) => {
      if (userId === 'u1') return member({ userId, goals: [{ title: 'Bieganie', type: 'RECURRING', visibility: 'FULL', weekPercent: 66 }, { title: 'Sekretny cel', type: 'ONE_TIME', visibility: 'PRIVATE', weekPercent: 10 }] });
      if (userId === 'u2') return member({ userId, roastLevel: 1, screen: { status: 'MISSING' } as never });
      return member({ userId, optIn: false });
    }),
  };
  const provider: LlmProvider = { name: 'mock', isAvailable: () => true, complete: jest.fn(async () => ({ text: await llmText(), model: 'grok-test', inputTokens: 1, outputTokens: 1 })) };
  const reg = new LlmRegistry();
  reg.override('REPORT', provider);
  const notifications = { sendPush: jest.fn().mockResolvedValue(undefined) };
  const activity = { publish: jest.fn().mockResolvedValue(undefined) };
  const svc = new ReportGeneratorService(prisma as never, reg, stats as never, notifications as never, activity as never);
  return { svc, report, titles, notifications, activity, provider, stats };
}

describe('ReportGeneratorService idempotency', () => {
  it('publishes once; a second (retried) run does not publish again', async () => {
    const s = setup(async () => VALID);
    expect(await s.svc.runReport('r1')).toBe('PUBLISHED');
    expect(await s.svc.runReport('r1')).toBe('SKIPPED');
    expect(s.report.status).toBe('PUBLISHED');
    expect(s.activity.publish).toHaveBeenCalledTimes(1);
    expect(s.activity.publish).toHaveBeenCalledWith('u1', 'WEEKLY_REPORT', { reportId: 'r1' });
    // muted member u3 gets no push; opted-out u3 has no section
    expect(s.notifications.sendPush).toHaveBeenCalledTimes(2);
    expect(s.notifications.sendPush.mock.calls[0][2]).toBe('Cotygodniowy raport kompromitacji jest już dostępny. 💀');
  });

  it('concurrent runs: only one claims and publishes', async () => {
    const s = setup(async () => VALID);
    const res = await Promise.all([s.svc.runReport('r1'), s.svc.runReport('r1'), s.svc.runReport('r1')]);
    expect(res.filter((r) => r === 'PUBLISHED')).toHaveLength(1);
    expect(s.activity.publish).toHaveBeenCalledTimes(1);
    expect(s.report.attempts).toBe(1);
  });

  it('marks FAILED on invalid output (after one regeneration) and retries on the next tick', async () => {
    const outputs = ['not json', '{"intro":"x"}', VALID];
    const s = setup(async () => outputs.shift()!);
    expect(await s.svc.runReport('r1')).toBe('FAILED');
    expect(s.report).toMatchObject({ status: 'FAILED', attempts: 1, lockedUntil: null });
    expect(s.activity.publish).not.toHaveBeenCalled();
    expect(await s.svc.runReport('r1')).toBe('PUBLISHED');
    expect(s.report.attempts).toBe(2);
  });

  it('stops after max attempts', async () => {
    const s = setup(async () => {
      throw new LlmCallError('down', false);
    });
    for (let i = 0; i < 5; i++) await s.svc.runReport('r1');
    expect(s.report.attempts).toBe(3);
    expect(s.report.status).toBe('FAILED');
  });

  it('prompt payload never contains PRIVATE goal titles; opted-out members are excluded', async () => {
    const s = setup(async () => VALID);
    await s.svc.runReport('r1');
    const req = (s.provider.complete as jest.Mock).mock.calls[0][0];
    expect(req.jsonMode).toBe(true);
    expect(req.system + req.user).not.toContain('Sekretny cel');
    expect(req.user).not.toContain('"u3"');
  });
});

describe('report validator', () => {
  const members = [toShareableMember(member({ userId: 'u1', roastLevel: 1 })), toShareableMember(member({ userId: 'u2', roastLevel: 4 }))];
  const facts = { members };
  const mk = (b1: string, b2 = 'Ok.', intro = 'Tydzień minął.') => ({ intro, sections: [{ userId: 'u1', heading: 'u1', body: b1 }, { userId: 'u2', heading: 'u2', body: b2 }], summary: 'Koniec.' });

  it('enforces per-member intensity and group-wide minimum', () => {
    expect(validateReport(mk('Kurwa, słabo.'), { members, groupLevel: 1, facts, privateStrings: [] }).join()).toMatch(/section u1/);
    expect(validateReport(mk('Słabo.', 'Kurwa, słabo.'), { members, groupLevel: 1, facts, privateStrings: [] })).toEqual([]);
    expect(validateReport(mk('Słabo.', 'Ok.', 'Kurwa, tydzień.'), { members, groupLevel: 1, facts, privateStrings: [] }).join()).toMatch(/intro/);
  });

  it('rejects invented numbers, missing sections, cheating accusations and private strings', () => {
    expect(validateReport(mk('Aż 777 minut!'), { members, groupLevel: 1, facts, privateStrings: [] }).join()).toMatch(/777/);
    expect(validateReport({ ...mk('x'), sections: [] }, { members, groupLevel: 1, facts, privateStrings: [] }).join()).toMatch(/missing section/);
    expect(validateReport(mk('Brak danych, czyli oszust.'), { members, groupLevel: 1, facts, privateStrings: [] }).join()).toMatch(/cheater/);
    expect(validateReport(mk('Sekretny cel leży.'), { members, groupLevel: 1, facts, privateStrings: ['Sekretny cel'] }).join()).toMatch(/must not be shared/);
  });

  it('parses JSON wrapped in code fences', () => {
    expect(parseReportJson('```json\n' + VALID + '\n```')?.sections).toHaveLength(2);
    expect(parseReportJson('nope')).toBeNull();
  });
});

describe('dueReportWeekStart', () => {
  it('is due from Sunday 20:00 local for the Monday–Sunday week', () => {
    // 2026-12-06 is a Sunday; 20:30 Warsaw = 19:30 UTC
    expect(dueReportWeekStart(new Date('2026-12-06T19:30:00Z'), 'Europe/Warsaw')).toBe('2026-11-30');
    expect(dueReportWeekStart(new Date('2026-12-06T18:30:00Z'), 'Europe/Warsaw')).toBeNull();
    expect(dueReportWeekStart(new Date('2026-12-07T10:00:00Z'), 'Europe/Warsaw')).toBe('2026-11-30'); // catch-up
    expect(dueReportWeekStart(new Date('2026-12-08T10:00:00Z'), 'Europe/Warsaw')).toBeNull();
  });
});
