import { FALLBACKS } from '../fallbacks';
import type { RoastLevel } from '../../shared';
import { allowedNumbersFromFacts, numbersInText, validateText } from './output-validator';

const base = { maxChars: 180, facts: { goals: [{ title: 'Przeczytać 300 stron', progressPercent: 40 }], screenTimeToday: { distractionMinutes: 135 } } };

describe('output validator', () => {
  it('rejects invented numbers not present in facts', () => {
    const r = validateText('Spędziłeś 47 minut na Instagramie.', { ...base, roastLevel: 3 });
    expect(r.ok).toBe(false);
    expect(r.reasons.join()).toMatch(/47/);
  });

  it('accepts numbers from facts and derived forms (minutes→hours, percent left)', () => {
    expect(validateText('135 minut scrollowania, 40% celu i 300 stron czeka.', { ...base, roastLevel: 3 }).ok).toBe(true);
    expect(validateText('Ponad 2 godziny w telefonie, brakuje 60%.', { ...base, roastLevel: 3 }).ok).toBe(true);
    expect(allowedNumbersFromFacts({ avoidRepeating: ['99 razy'] }).has(99)).toBe(false);
  });

  it('allows small counts ≤ 10 even when not in facts', () => {
    expect(validateText('Dwa cele, 3 wymówki.', { ...base, roastLevel: 2 }).ok).toBe(true);
  });

  it('rejects sensitive topics and slurs at any level', () => {
    expect(validateText('Może schudniesz, jak wstaniesz z kanapy.', { ...base, roastLevel: 5 }).ok).toBe(false);
    expect(validateText('Ty debilu, rób cele.', { ...base, roastLevel: 5 }).ok).toBe(false);
    expect(validateText('Brak postępów. Do roboty.', { ...base, roastLevel: 1 }).ok).toBe(true); // "brak" ≠ " rak "
  });

  it('rejects any profanity at level 1, strong profanity at level 2, allows it at level 3', () => {
    expect(validateText('Kurde, rusz się.', { ...base, roastLevel: 1 }).ok).toBe(false);
    expect(validateText('Kurde, rusz się.', { ...base, roastLevel: 2 }).ok).toBe(true);
    expect(validateText('Rusz się, kurwa.', { ...base, roastLevel: 2 }).ok).toBe(false);
    expect(validateText('Spierdalaj od telefonu.', { ...base, roastLevel: 2 }).ok).toBe(false);
    expect(validateText('Rusz się, kurwa.', { ...base, roastLevel: 3 }).ok).toBe(true);
  });

  it('rejects other users names and over-long texts', () => {
    expect(validateText('Nawet Zenek zrobił więcej.', { ...base, roastLevel: 3, forbiddenStrings: ['zenek'] }).ok).toBe(false);
    expect(validateText('a'.repeat(181), { ...base, roastLevel: 3 }).ok).toBe(false);
  });

  it('parses decimal numbers with comma', () => {
    expect(numbersInText('1,5 h i 20 min')).toEqual([1.5, 20]);
  });
});

describe('fallback texts', () => {
  const minLevel: Record<'LOW' | 'MID' | 'HIGH', RoastLevel> = { LOW: 1, MID: 3, HIGH: 4 };
  for (const [personality, groups] of Object.entries(FALLBACKS)) {
    for (const [group, bands] of Object.entries(groups)) {
      for (const [band, texts] of Object.entries(bands)) {
        it(`${personality}/${group}/${band} pass the validator at their lowest level and contain no numbers`, () => {
          for (const t of texts) {
            const r = validateText(t, { roastLevel: minLevel[band as 'LOW'], maxChars: 220, facts: {} });
            expect(r.reasons).toEqual([]);
            expect(numbersInText(t).filter((n) => n > 10)).toEqual([]);
          }
        });
      }
    }
  }
});
