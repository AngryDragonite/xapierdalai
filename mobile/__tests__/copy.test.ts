import { PERSONALITIES, ROAST_LEVELS } from '../src/shared';
import { COPY, LOCAL_SAMPLE_ROASTS, bandFor, fill, hasRealStats, statsConfrontation, t, tAll, type CopyKey } from '../src/copy';

// `chuj` needs a word start ("Przesłuchuję" is innocent)
const VULGAR = /(kurw|jeb|pierd|(?<!\p{L})chuj|gówn|sra[ćłj]|zesra|(?<!\p{L})dup[aąęeyo]|cholera|cholery|kurde|kurcz|wkurw|spieprz|szlag|do diabła|do licha|zapierdol)/iu;
const KEYS = Object.keys(COPY) as CopyKey[];

describe('copy bands', () => {
  test('bandFor maps levels to bands, unknown → safest', () => {
    expect(bandFor(1)).toBe('L1');
    expect(bandFor(2)).toBe('L23');
    expect(bandFor(3)).toBe('L23');
    expect(bandFor(4)).toBe('L45');
    expect(bandFor(5)).toBe('L45');
    expect(bandFor(0)).toBe('L1');
    expect(bandFor(99)).toBe('L1');
    expect(bandFor(NaN)).toBe('L1');
  });

  test('t picks from the right band', () => {
    const ctx4 = { personality: 'TRAINER' as const, level: 4 };
    expect(COPY.taskCompleted.TRAINER.L45).toContain(t('taskCompleted', ctx4));
    const ctx2 = { personality: 'GENERAL' as const, level: 2 };
    expect(COPY.taskCompleted.GENERAL.L23).toContain(t('taskCompleted', ctx2));
    const ctx1 = { personality: 'GRANDMA' as const, level: 1 };
    expect(COPY.taskCompleted.GRANDMA.L1).toContain(t('taskCompleted', ctx1));
  });

  test('missing band falls back downwards only', () => {
    // acTitle GRANDMA has only L1
    expect(tAll('acTitle', { personality: 'GRANDMA', level: 5 })).toEqual(COPY.acTitle.GRANDMA.L1);
    // TRAINER acTitle has L1 and L45 – level 3 must NOT get the L45 line
    expect(tAll('acTitle', { personality: 'TRAINER', level: 3 })).toEqual(COPY.acTitle.TRAINER.L1);
  });

  test('every key × personality has non-empty L1 texts', () => {
    for (const k of KEYS) for (const p of PERSONALITIES) expect(tAll(k, { personality: p, level: 1 }).length).toBeGreaterThan(0);
  });

  test('level 1 NEVER returns vulgar text (all keys, personalities, many random picks)', () => {
    for (const k of KEYS)
      for (const p of PERSONALITIES) {
        for (const line of tAll(k, { personality: p, level: 1 })) expect(line).not.toMatch(VULGAR);
        for (let i = 0; i < 20; i++) expect(t(k, { personality: p, level: 1 }, { minutes: 5, percent: 10, count: 1, streak: 2 })).not.toMatch(VULGAR);
      }
    for (const p of PERSONALITIES) expect(LOCAL_SAMPLE_ROASTS[p].L1).not.toMatch(VULGAR);
  });

  test('sanity: the vulgarity detector does catch level 4–5 texts', () => {
    expect(COPY.acBrokenFinal.TRAINER.L45[0]).toMatch(VULGAR);
  });

  test('broken button sequence has 3 ordered lines for all combos', () => {
    for (const p of PERSONALITIES) for (const l of ROAST_LEVELS) expect(tAll('acBrokenSequence', { personality: p, level: l })).toHaveLength(3);
  });
});

describe('fill & stats confrontation', () => {
  test('fill returns null when a value is missing (never invents numbers)', () => {
    expect(fill('A {x} B', { x: 3 })).toBe('A 3 B');
    expect(fill('A {x} B', {})).toBeNull();
    expect(fill('A {x} B', { x: NaN })).toBeNull();
  });

  test('stats confrontation only uses provided real numbers', () => {
    const ctx = { personality: 'TRAINER' as const, level: 3 };
    expect(statsConfrontation(ctx, {})).toEqual([]);
    expect(hasRealStats({ screenMinutesToday: null })).toBe(false);
    const lines = statsConfrontation(ctx, { screenMinutesToday: 123.4 });
    expect(lines.join(' ')).toContain('123');
    expect(lines).toHaveLength(2); // one stat + outro
    const all = statsConfrontation(ctx, { screenMinutesToday: 50, planPercent: 40, exceededLimits: 2, streak: 3 });
    expect(all).toHaveLength(5);
    all.forEach(l => expect(l).not.toMatch(/\{\w+\}/));
  });
});
