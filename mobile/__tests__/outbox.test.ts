import { Outbox, type KeyValueStore, type OutboxOp } from '../src/state/outbox';
import { UUID_V4_RE, uuidv4 } from '../src/api/uuid';

class MemStore implements KeyValueStore {
  data = new Map<string, string>();
  async getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  async setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  async removeItem(k: string) {
    this.data.delete(k);
  }
}

class NetErr extends Error {
  isNetwork = true;
}
const classify = (e: unknown) => (e instanceof NetErr ? ('RETRY' as const) : ('DROP' as const));

/** fake idempotent server: applies each clientOpId once, replays return duplicate */
function fakeServer() {
  const applied = new Map<string, number>();
  let effects = 0;
  return {
    get effects() {
      return effects;
    },
    calls: [] as string[],
    async handle(op: OutboxOp) {
      this.calls.push(op.clientOpId);
      if (applied.has(op.clientOpId)) return { duplicate: true };
      applied.set(op.clientOpId, 1);
      effects++;
      return { duplicate: false };
    },
  };
}

const op = (id: string, path = '/goals/g1/complete') => ({ clientOpId: id, path, body: { clientOpId: id, clientTimestamp: 'x' } });

describe('uuidv4', () => {
  test('format & uniqueness', () => {
    const set = new Set(Array.from({ length: 1000 }, () => uuidv4()));
    expect(set.size).toBe(1000);
    set.forEach(u => expect(u).toMatch(UUID_V4_RE));
    expect(uuidv4(() => 0)).toMatch(UUID_V4_RE);
  });
});

describe('Outbox', () => {
  test('enqueue dedupes by clientOpId (also concurrently)', async () => {
    const ob = new Outbox(new MemStore());
    const res = await Promise.all([ob.enqueue(op('a')), ob.enqueue(op('a')), ob.enqueue(op('b'))]);
    expect(res.filter(Boolean)).toHaveLength(2);
    expect((await ob.list()).map(o => o.clientOpId)).toEqual(['a', 'b']);
  });

  test('replay sends FIFO and empties the queue', async () => {
    const ob = new Outbox(new MemStore());
    const server = fakeServer();
    await ob.enqueue(op('1'));
    await ob.enqueue(op('2'));
    await ob.enqueue(op('3'));
    const r = await ob.replay(o => server.handle(o), classify);
    expect(server.calls).toEqual(['1', '2', '3']);
    expect(r.sent).toHaveLength(3);
    expect(r.remaining).toBe(0);
  });

  test('concurrent replays are single-flight – no op is sent twice', async () => {
    const ob = new Outbox(new MemStore());
    const server = fakeServer();
    for (const id of ['a', 'b', 'c']) await ob.enqueue(op(id));
    const slow = (o: OutboxOp) => new Promise(r => setTimeout(() => r(server.handle(o)), 5));
    await Promise.all([ob.replay(slow, classify), ob.replay(slow, classify), ob.replay(slow, classify)]);
    expect(server.calls).toEqual(['a', 'b', 'c']);
    expect(server.effects).toBe(3);
  });

  test('network failure keeps the op (same clientOpId) and stops; later replay dedupes server-side', async () => {
    const ob = new Outbox(new MemStore());
    const server = fakeServer();
    await ob.enqueue(op('x'));
    await ob.enqueue(op('y'));
    // server processed 'x' but the response got lost
    let first = true;
    const flaky = async (o: OutboxOp) => {
      const res = await server.handle(o);
      if (first) {
        first = false;
        throw new NetErr('lost response');
      }
      return res;
    };
    const r1 = await ob.replay(flaky, classify);
    expect(r1.stoppedEarly).toBe(true);
    expect(r1.remaining).toBe(2);
    expect((await ob.list())[0].attempts).toBe(1);
    const r2 = await ob.replay(o => server.handle(o), classify);
    expect(r2.remaining).toBe(0);
    expect(server.calls).toEqual(['x', 'x', 'y']); // x re-sent with the SAME id
    expect(server.effects).toBe(2); // …and applied only once
    expect((r2.sent[0].result as { duplicate: boolean }).duplicate).toBe(true);
  });

  test('permanent 4xx errors are dropped, not retried forever', async () => {
    const ob = new Outbox(new MemStore());
    await ob.enqueue(op('bad'));
    await ob.enqueue(op('good'));
    const server = fakeServer();
    const r = await ob.replay(async o => {
      if (o.clientOpId === 'bad') throw new Error('GOAL_NOT_FOUND');
      return server.handle(o);
    }, classify);
    expect(r.dropped.map(d => d.op.clientOpId)).toEqual(['bad']);
    expect(r.sent.map(d => d.op.clientOpId)).toEqual(['good']);
    expect(r.remaining).toBe(0);
  });

  test('enqueue during replay is kept', async () => {
    const store = new MemStore();
    const ob = new Outbox(store);
    const server = fakeServer();
    await ob.enqueue(op('1'));
    const p = ob.replay(async o => {
      await ob.enqueue(op('late'));
      return server.handle(o);
    }, classify);
    await p;
    expect((await ob.list()).map(o => o.clientOpId)).toEqual(['late']);
  });

  test('subscribers get counts; clear empties', async () => {
    const ob = new Outbox(new MemStore());
    const counts: number[] = [];
    ob.subscribe(c => counts.push(c));
    await ob.enqueue(op('1'));
    await ob.clear();
    expect(counts).toEqual([1, 0]);
  });
});
