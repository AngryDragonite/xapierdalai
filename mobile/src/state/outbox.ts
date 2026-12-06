/**
 * Offline outbox for progress mutations (spec §23). PURE – no React Native imports, storage & sender are
 * injected, so it is unit-testable. Every op carries the clientOpId generated when the user acted;
 * replay re-sends the SAME clientOpId, the backend dedupes (idempotency, spec §19.2).
 */
export interface OutboxOp {
  clientOpId: string;
  method: 'POST';
  path: string;
  body: Record<string, unknown>;
  enqueuedAt: string;
  attempts: number;
  /** optional human description for the UI */
  label?: string;
}

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** RETRY = keep op and stop this replay (network down / 5xx / auth); DROP = server rejected it for good. */
export type FailureVerdict = 'RETRY' | 'DROP';

export interface ReplayResult {
  sent: { op: OutboxOp; result: unknown }[];
  dropped: { op: OutboxOp; error: unknown }[];
  remaining: number;
  stoppedEarly: boolean;
}

export class Outbox {
  private lock: Promise<unknown> = Promise.resolve();
  private replaying: Promise<ReplayResult> | null = null;
  private listeners = new Set<(count: number) => void>();

  constructor(private readonly storage: KeyValueStore, private readonly key = 'xap.outbox') {}

  /** serialize all storage mutations so concurrent enqueue/remove never lose writes */
  private withLock<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.lock.then(fn, fn);
    this.lock = next.catch(() => undefined);
    return next;
  }

  private async read(): Promise<OutboxOp[]> {
    const raw = await this.storage.getItem(this.key);
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as OutboxOp[]) : [];
    } catch {
      return [];
    }
  }

  private async write(ops: OutboxOp[]) {
    if (ops.length) await this.storage.setItem(this.key, JSON.stringify(ops));
    else await this.storage.removeItem(this.key);
    this.listeners.forEach(l => l(ops.length));
  }

  subscribe(l: (count: number) => void): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  list(): Promise<OutboxOp[]> {
    return this.withLock(() => this.read());
  }

  async count(): Promise<number> {
    return (await this.list()).length;
  }

  /** Adds an op unless one with the same clientOpId is already queued. Returns false for duplicates. */
  enqueue(op: Omit<OutboxOp, 'attempts' | 'enqueuedAt' | 'method'> & Partial<Pick<OutboxOp, 'enqueuedAt'>>): Promise<boolean> {
    return this.withLock(async () => {
      const ops = await this.read();
      if (ops.some(o => o.clientOpId === op.clientOpId)) return false;
      ops.push({ method: 'POST', attempts: 0, enqueuedAt: op.enqueuedAt ?? new Date().toISOString(), ...op });
      await this.write(ops);
      return true;
    });
  }

  private remove(clientOpId: string) {
    return this.withLock(async () => {
      const ops = await this.read();
      await this.write(ops.filter(o => o.clientOpId !== clientOpId));
    });
  }

  private bumpAttempts(clientOpId: string) {
    return this.withLock(async () => {
      const ops = await this.read();
      await this.write(ops.map(o => (o.clientOpId === clientOpId ? { ...o, attempts: o.attempts + 1 } : o)));
    });
  }

  clear() {
    return this.withLock(() => this.write([]));
  }

  /**
   * Sends queued ops in FIFO order. Single-flight: concurrent calls share the same run, so an op is never
   * sent twice in parallel. Stops at the first RETRY verdict to keep ordering (e.g. check → uncheck).
   */
  replay(send: (op: OutboxOp) => Promise<unknown>, classify: (error: unknown) => FailureVerdict): Promise<ReplayResult> {
    if (this.replaying) return this.replaying;
    this.replaying = (async () => {
      const result: ReplayResult = { sent: [], dropped: [], remaining: 0, stoppedEarly: false };
      const ops = await this.list();
      for (const op of ops) {
        try {
          const r = await send(op);
          await this.remove(op.clientOpId);
          result.sent.push({ op, result: r });
        } catch (error) {
          if (classify(error) === 'DROP') {
            await this.remove(op.clientOpId);
            result.dropped.push({ op, error });
          } else {
            await this.bumpAttempts(op.clientOpId);
            result.stoppedEarly = true;
            break;
          }
        }
      }
      result.remaining = await this.count();
      return result;
    })().finally(() => {
      this.replaying = null;
    });
    return this.replaying;
  }
}
