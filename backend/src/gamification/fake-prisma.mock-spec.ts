/* In-memory PrismaService stand-in for gamification unit tests (no Postgres in this environment). */
/* eslint-disable @typescript-eslint/no-explicit-any */

type Row = Record<string, any>;

function cmp(a: any, b: any): number {
  const x = a instanceof Date ? a.getTime() : a;
  const y = b instanceof Date ? b.getTime() : b;
  return x < y ? -1 : x > y ? 1 : 0;
}

function matchValue(v: any, cond: any): boolean {
  if (cond === null) return v === null || v === undefined;
  if (cond instanceof Date) return v instanceof Date && v.getTime() === cond.getTime();
  if (typeof cond === 'object' && !Array.isArray(cond)) {
    for (const [op, arg] of Object.entries(cond)) {
      if (op === 'gt' && !(v != null && cmp(v, arg) > 0)) return false;
      if (op === 'gte' && !(v != null && cmp(v, arg) >= 0)) return false;
      if (op === 'lt' && !(v != null && cmp(v, arg) < 0)) return false;
      if (op === 'lte' && !(v != null && cmp(v, arg) <= 0)) return false;
      if (op === 'in' && !(arg as any[]).includes(v)) return false;
      if (op === 'not' && matchValue(v, arg)) return false;
      if (op === 'equals' && v !== arg) return false;
    }
    return true;
  }
  return v === cond;
}

export class FakePrisma {
  tables: Record<string, Row[]> = {
    userSettings: [],
    userStats: [],
    xpLedgerEntry: [],
    userAchievement: [],
    anomalyFlag: [],
    progressEntry: [],
    goal: [],
    goalCycle: [],
    streak: [],
    restDay: [],
    groupMember: [],
    weeklyReport: [],
  };
  private seq = 0;

  /** relation resolvers: model → field → (row) => related row */
  private relations: Record<string, Record<string, (r: Row) => Row | undefined>> = {
    streak: { goal: (r) => this.tables.goal.find((g) => g.id === r.goalId) },
    goalCycle: { goal: (r) => this.tables.goal.find((g) => g.id === r.goalId) },
  };

  matches(model: string, row: Row, where: Row = {}): boolean {
    for (const [k, cond] of Object.entries(where)) {
      if (cond === undefined) continue;
      if (k === 'OR') {
        if (!(cond as Row[]).some((c) => this.matches(model, row, c))) return false;
        continue;
      }
      const rel = this.relations[model]?.[k];
      if (rel) {
        const related = rel(row);
        if (!related || !this.matches('goal', related, cond)) return false;
        continue;
      }
      if (k === 'details') continue; // json path filters: treated as "no match" via caller semantics below
      if (!matchValue(row[k], cond)) return false;
    }
    return true;
  }

  private project(model: string, row: Row, select?: Row): Row {
    const out: Row = { ...row };
    if (model === 'goal' && select?.cycles) {
      const where = select.cycles.where ?? {};
      out.cycles = this.tables.goalCycle.filter((c) => c.goalId === row.id && this.matches('goalCycle', c, where));
    }
    for (const [field, rel] of Object.entries(this.relations[model] ?? {})) {
      if (select?.[field]) out[field] = rel(row);
    }
    return out;
  }

  private model(name: string, defaults: () => Row = () => ({})) {
    const t = () => this.tables[name];
    const uniqueKeys: Record<string, string[]> = {
      xpLedgerEntry: ['dedupeKey'],
      userAchievement: ['userId', 'code'],
      userStats: ['userId'],
    };
    const violates = (row: Row) => {
      const keys = uniqueKeys[name];
      return keys && t().some((r) => keys.every((k) => r[k] === row[k]));
    };
    const p2002 = () => Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    return {
      findMany: jest.fn(async (args: Row = {}) => {
        let rows = t().filter((r) => this.matches(name, r, args.where));
        if (args.distinct) {
          const seen = new Set<string>();
          rows = rows.filter((r) => {
            const k = args.distinct.map((d: string) => r[d]).join('|');
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
        }
        if (args.orderBy) {
          const [[f, dir]] = Object.entries(args.orderBy) as [string, string][];
          rows = [...rows].sort((a, b) => cmp(a[f], b[f]) * (dir === 'desc' ? -1 : 1));
        }
        if (args.take) rows = rows.slice(0, args.take);
        return rows.map((r) => this.project(name, r, args.select));
      }),
      findFirst: jest.fn(async (args: Row = {}) => {
        if (args.where?.details) return null;
        const r = t().find((x) => this.matches(name, x, args.where));
        return r ? this.project(name, r, args.select) : null;
      }),
      findUnique: jest.fn(async (args: Row) => {
        const r = t().find((x) => this.matches(name, x, args.where));
        return r ? this.project(name, r, args.select) : null;
      }),
      count: jest.fn(async (args: Row = {}) => t().filter((r) => this.matches(name, r, args.where)).length),
      aggregate: jest.fn(async (args: Row) => {
        const rows = t().filter((r) => this.matches(name, r, args.where));
        return { _sum: { value: rows.reduce((a, r) => a + (r.value ?? 0), 0) } };
      }),
      create: jest.fn(async (args: Row) => {
        const row = { id: `id${++this.seq}`, createdAt: new Date(), ...defaults(), ...args.data };
        if (violates(row)) throw p2002();
        t().push(row);
        return row;
      }),
      update: jest.fn(async (args: Row) => {
        const r = t().find((x) => this.matches(name, x, args.where));
        if (!r) throw new Error(`${name} not found`);
        Object.assign(r, args.data);
        return r;
      }),
      updateMany: jest.fn(async (args: Row) => {
        const rows = t().filter((x) => this.matches(name, x, args.where));
        rows.forEach((r) => Object.assign(r, args.data));
        return { count: rows.length };
      }),
      upsert: jest.fn(async (args: Row) => {
        const r = t().find((x) => this.matches(name, x, args.where));
        if (r) return Object.assign(r, args.update);
        const row = { id: `id${++this.seq}`, ...defaults(), ...args.create };
        t().push(row);
        return row;
      }),
    };
  }

  userSettings = this.model('userSettings');
  userStats = this.model('userStats', () => ({ xp: 0, level: 1, legendaryPraiseAt: null, legendaryPraisePersonality: null, legendaryPraiseMessage: null }));
  xpLedgerEntry = this.model('xpLedgerEntry');
  userAchievement = this.model('userAchievement', () => ({ unlockedAt: new Date() }));
  anomalyFlag = this.model('anomalyFlag');
  progressEntry = this.model('progressEntry');
  goal = this.model('goal');
  goalCycle = this.model('goalCycle');
  streak = this.model('streak', () => ({ current: 0, longest: 0, lastPeriodKey: null, history: [] }));
  restDay = this.model('restDay');
  groupMember = this.model('groupMember');
  weeklyReport = this.model('weeklyReport');

  $queryRaw = jest.fn(async () => []);
  $transaction = jest.fn(async (fn: (tx: any) => Promise<any>) => {
    // emulate rollback on error
    const ledgerBefore = [...this.tables.xpLedgerEntry];
    const statsBefore = this.tables.userStats.map((r) => ({ ...r }));
    try {
      return await fn(this);
    } catch (e) {
      this.tables.xpLedgerEntry = ledgerBefore;
      this.tables.userStats = statsBefore;
      throw e;
    }
  });
}
