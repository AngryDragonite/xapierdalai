/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * TEST-ONLY minimal in-memory stand-in for PrismaService (no Postgres in this environment).
 * Supports the subset of the Prisma API used by backend-core services: findUnique/findFirst/findMany/
 * create/createMany/update/updateMany/upsert/delete/deleteMany/count, equality + common operators,
 * compound unique selectors (`a_b: {a, b}`), orderBy, take, `increment`/`decrement`, unique-constraint
 * violations (P2002) and missing records (P2025). `$transaction` runs callbacks against the same store
 * (no rollback). Relation filters, include/select and nested writes are NOT supported.
 */
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';

type Row = Record<string, any>;

const MODELS_WITH_ID = new Set([
  'user', 'refreshToken', 'deviceToken', 'goal', 'goalVersion', 'checkpoint', 'goalCycle', 'progressEntry', 'restDay',
  'xpLedgerEntry', 'streak', 'anomalyFlag', 'aiMessage', 'group', 'activityEvent', 'taunt', 'weeklyReport', 'contentReport', 'adminAuditLog',
  'passwordResetCode',
]);

const UNIQUES: Record<string, string[][]> = {
  user: [['email'], ['username']],
  refreshToken: [['tokenHash']],
  deviceToken: [['token']],
  userSettings: [['userId']],
  userStats: [['userId']],
  goalVersion: [['goalId', 'version']],
  goalCycle: [['goalId', 'periodStart']],
  progressEntry: [['userId', 'clientOpId']],
  idempotencyRecord: [['userId', 'key']],
  screenTimeDaily: [['userId', 'deviceId', 'date', 'packageName']],
  screenTimeSync: [['userId', 'deviceId', 'date']],
  monitoredApp: [['userId', 'packageName']],
};

const DEFAULTS: Record<string, () => Row> = {
  passwordResetCode: () => ({ attempts: 0, usedAt: null, createdAt: new Date() }),
  user: () => ({ avatar: null, birthYear: null, declaredAge: null, declaredAgeAt: null, gender: null, onboardingCompleted: false, createdAt: new Date(), updatedAt: new Date(), deletedAt: null, role: 'USER', bannedAt: null, bannedReason: null }),
  userSettings: () => ({
    personality: 'TRAINER', roastLevel: 2, roastMode: 'FIXED', notificationsEnabled: true, dailyNotificationBudget: 5,
    notificationWindowStart: 540, notificationWindowEnd: 1260, quietHours: [], fakeAntiCheatEnabled: true, tauntsEnabled: true,
    groupRoastOptIn: true, trackingConsent: false, trackingConsentAt: null, screenTimeVisibility: 'TOTALS_ONLY',
    timezone: 'Europe/Warsaw', updatedAt: new Date(),
  }),
  userStats: () => ({ xp: 0, level: 1, legendaryPraiseAt: null, updatedAt: new Date() }),
  refreshToken: () => ({ revokedAt: null, createdAt: new Date() }),
  goal: () => ({
    description: null, status: 'ACTIVE', visibility: 'PERCENT_ONLY', targetValue: null, unit: null, deadline: null,
    recurrencePeriod: null, timesPerPeriod: null, restWeekdays: [], limitedPackages: [], version: 1, completedAt: null,
    createdAt: new Date(), updatedAt: new Date(), deletedAt: null,
  }),
  goalVersion: () => ({ validFrom: new Date() }),
  checkpoint: () => ({ weight: 1, completedAt: null, xpGranted: false, deletedAt: null }),
  goalCycle: () => ({ achieved: 0, completed: false, dataComplete: true }),
  progressEntry: () => ({ cycleId: null, checkpointId: null, value: null, clientTimestamp: null, occurredAt: new Date(), revertedAt: null }),
  idempotencyRecord: () => ({ createdAt: new Date() }),
  restDay: () => ({ goalId: null }),
  monitoredApp: () => ({ countsAsDistraction: true, dailyLimitMinutes: null }),
  screenTimeDaily: () => ({ launches: null, longestSessionMs: 0, nightMs: 0, hourlyMs: [], updatedAt: new Date() }),
  screenTimeSync: () => ({ lastSyncAt: new Date(), clockSkewMs: 0 }),
};

const OPERATORS = new Set(['equals', 'in', 'notIn', 'not', 'lt', 'lte', 'gt', 'gte', 'contains', 'startsWith', 'has', 'hasSome', 'mode']);

const norm = (v: any) => (v instanceof Date ? v.getTime() : v);
const isPlainObject = (v: any) => v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
const clone = (r: Row): Row => {
  const out: Row = {};
  for (const [k, v] of Object.entries(r)) out[k] = Array.isArray(v) ? [...v] : v instanceof Date ? new Date(v) : isPlainObject(v) ? JSON.parse(JSON.stringify(v)) : v;
  return out;
};

function knownError(code: string, message: string) {
  return new Prisma.PrismaClientKnownRequestError(message, { code, clientVersion: 'fake' });
}

function matchValue(actual: any, cond: any): boolean {
  if (!isPlainObject(cond)) {
    if (Array.isArray(cond)) return JSON.stringify(actual) === JSON.stringify(cond);
    return norm(actual) === norm(cond) || (actual === undefined && cond === null);
  }
  for (const [op, v] of Object.entries(cond)) {
    const a = norm(actual);
    switch (op) {
      case 'equals': if (!matchValue(actual, v)) return false; break;
      case 'in': if (!(v as any[]).map(norm).includes(a)) return false; break;
      case 'notIn': if ((v as any[]).map(norm).includes(a)) return false; break;
      case 'not': if (matchValue(actual, v)) return false; break;
      case 'lt': if (!(a !== null && a !== undefined && a < norm(v))) return false; break;
      case 'lte': if (!(a !== null && a !== undefined && a <= norm(v))) return false; break;
      case 'gt': if (!(a !== null && a !== undefined && a > norm(v))) return false; break;
      case 'gte': if (!(a !== null && a !== undefined && a >= norm(v))) return false; break;
      case 'contains': if (!(typeof actual === 'string' && actual.includes(v as string))) return false; break;
      case 'startsWith': if (!(typeof actual === 'string' && actual.startsWith(v as string))) return false; break;
      case 'has': if (!(Array.isArray(actual) && actual.includes(v))) return false; break;
      case 'hasSome': if (!(Array.isArray(actual) && (v as any[]).some((x) => actual.includes(x)))) return false; break;
      case 'mode': break;
      default: throw new Error(`fake-prisma: unsupported operator ${op}`);
    }
  }
  return true;
}

export function matchWhere(row: Row, where: any): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === 'AND') { if (!(Array.isArray(cond) ? cond : [cond]).every((w) => matchWhere(row, w))) return false; continue; }
    if (key === 'OR') { if (!(cond as any[]).some((w) => matchWhere(row, w))) return false; continue; }
    if (key === 'NOT') { if ((Array.isArray(cond) ? cond : [cond]).some((w) => matchWhere(row, w))) return false; continue; }
    const isCompound = key.includes('_') && isPlainObject(cond) && !Object.keys(cond as object).some((k) => OPERATORS.has(k));
    if (isCompound) { if (!matchWhere(row, cond)) return false; continue; }
    if (!matchValue(row[key], cond)) return false;
  }
  return true;
}

function sortRows(rows: Row[], orderBy: any): Row[] {
  if (!orderBy) return rows;
  const specs: [string, 'asc' | 'desc'][] = (Array.isArray(orderBy) ? orderBy : [orderBy]).flatMap((o: any) => Object.entries(o)) as any;
  return [...rows].sort((a, b) => {
    for (const [k, dir] of specs) {
      const x = norm(a[k]);
      const y = norm(b[k]);
      if (x === y) continue;
      const cmp = x === null || x === undefined ? -1 : y === null || y === undefined ? 1 : x < y ? -1 : 1;
      return dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

class FakeTable {
  rows: Row[] = [];
  constructor(private readonly name: string) {}

  private checkUnique(candidate: Row, ignore?: Row) {
    for (const keys of UNIQUES[this.name] ?? []) {
      const clash = this.rows.find((r) => r !== ignore && keys.every((k) => candidate[k] !== null && candidate[k] !== undefined && norm(r[k]) === norm(candidate[k])));
      if (clash) throw knownError('P2002', `Unique constraint failed on ${this.name}(${keys.join(',')})`);
    }
  }

  private applyData(target: Row, data: Row) {
    for (const [k, v] of Object.entries(data)) {
      if (v === undefined) continue;
      if (isPlainObject(v) && ('increment' in v || 'decrement' in v || 'set' in v || 'push' in v)) {
        const o = v as any;
        if ('increment' in o) target[k] = (target[k] ?? 0) + o.increment;
        if ('decrement' in o) target[k] = (target[k] ?? 0) - o.decrement;
        if ('set' in o) target[k] = o.set;
        if ('push' in o) target[k] = [...(target[k] ?? []), ...(Array.isArray(o.push) ? o.push : [o.push])];
      } else target[k] = v;
    }
    if ('updatedAt' in target) target.updatedAt = new Date();
  }

  async findUnique(args: any) { const r = this.rows.find((x) => matchWhere(x, args.where)); return r ? clone(r) : null; }
  async findUniqueOrThrow(args: any) { const r = await this.findUnique(args); if (!r) throw knownError('P2025', 'not found'); return r; }
  async findFirst(args: any = {}) { const r = sortRows(this.rows.filter((x) => matchWhere(x, args.where)), args.orderBy)[0]; return r ? clone(r) : null; }
  async findMany(args: any = {}) {
    let rows = sortRows(this.rows.filter((x) => matchWhere(x, args.where)), args.orderBy);
    if (args.skip) rows = rows.slice(args.skip);
    if (args.take !== undefined) rows = rows.slice(0, args.take);
    return rows.map(clone);
  }
  async count(args: any = {}) { return this.rows.filter((x) => matchWhere(x, args.where)).length; }
  async create(args: any) {
    const row: Row = { ...(DEFAULTS[this.name]?.() ?? {}) };
    if (MODELS_WITH_ID.has(this.name)) row.id = randomUUID();
    for (const [k, v] of Object.entries(args.data)) if (v !== undefined) row[k] = v;
    this.checkUnique(row);
    this.rows.push(row);
    return clone(row);
  }
  async createMany(args: any) { for (const d of args.data) await this.create({ data: d }); return { count: args.data.length }; }
  async update(args: any) {
    const r = this.rows.find((x) => matchWhere(x, args.where));
    if (!r) throw knownError('P2025', `${this.name} not found`);
    const next = { ...r };
    this.applyData(next, args.data);
    this.checkUnique(next, r);
    Object.assign(r, next);
    return clone(r);
  }
  async updateMany(args: any) {
    const rows = this.rows.filter((x) => matchWhere(x, args.where));
    for (const r of rows) this.applyData(r, args.data);
    return { count: rows.length };
  }
  async upsert(args: any) {
    const r = this.rows.find((x) => matchWhere(x, args.where));
    if (r) return this.update({ where: args.where, data: args.update });
    return this.create({ data: args.create });
  }
  async delete(args: any) {
    const idx = this.rows.findIndex((x) => matchWhere(x, args.where));
    if (idx < 0) throw knownError('P2025', `${this.name} not found`);
    const [r] = this.rows.splice(idx, 1);
    return clone(r);
  }
  async deleteMany(args: any = {}) {
    const before = this.rows.length;
    this.rows = this.rows.filter((x) => !matchWhere(x, args.where));
    return { count: before - this.rows.length };
  }
}

export type FakePrisma = Record<string, any> & {
  $tables: Record<string, FakeTable>;
  $transaction: (arg: any) => Promise<any>;
  table(name: string): FakeTable;
};

export function createFakePrisma(): FakePrisma {
  const tables: Record<string, FakeTable> = {};
  const table = (name: string) => (tables[name] ??= new FakeTable(name));
  const target: any = {
    $tables: tables,
    table,
    $connect: async () => undefined,
    $disconnect: async () => undefined,
  };
  const proxy: FakePrisma = new Proxy(target, {
    get(t, prop: string | symbol) {
      if (typeof prop === 'symbol') return t[prop];
      if (prop in t) return t[prop];
      if (prop === 'then') return undefined;
      return table(prop);
    },
  });
  target.$transaction = async (arg: any) => (typeof arg === 'function' ? arg(proxy) : Promise.all(arg));
  return proxy;
}
