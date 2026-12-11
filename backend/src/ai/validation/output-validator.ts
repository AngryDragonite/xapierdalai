import type { RoastLevel } from '../../shared';
import {
  PROVISIONAL_CHEATING_STEMS,
  PROVISIONAL_LEAK_STEMS,
  PROVISIONAL_MILD_PROFANITY,
  PROVISIONAL_SENSITIVE_STEMS,
  PROVISIONAL_SLURS,
  PROVISIONAL_STRONG_PROFANITY,
} from './word-lists';

/** Numbers ≤ this may appear without being in facts ("dwa razy", "1 cel"). TODO(spec §21): heuristic. */
export const PROVISIONAL_FREE_NUMBER_MAX = 10;

export interface ValidationOptions {
  roastLevel: RoastLevel;
  maxChars: number;
  /** facts JSON; every number in the text must be derivable from it. null = no number check */
  facts: unknown | null;
  /** strings that must never appear (other users' names, private goal titles, …) */
  forbiddenStrings?: string[];
  /** reports: forbid calling anybody a cheater (missing data ≠ cheating) */
  forbidCheatingWords?: boolean;
}

export interface ValidationResult {
  ok: boolean;
  reasons: string[];
}

const LETTERS = /[^a-ząćęłńóśźż]+/;

export function tokens(text: string): string[] {
  return text.toLowerCase().split(LETTERS).filter(Boolean);
}

export function profanityLevel(text: string): 0 | 1 | 2 {
  const toks = tokens(text);
  if (toks.some((t) => PROVISIONAL_STRONG_PROFANITY.some((s) => t.includes(s)))) return 2;
  if (toks.some((t) => PROVISIONAL_MILD_PROFANITY.some((s) => t.startsWith(s)))) return 1;
  return 0;
}

function containsStem(text: string, stems: string[]): string | null {
  const lower = ` ${text.toLowerCase()} `;
  const toks = tokens(text);
  for (const s of stems) {
    if (s.includes(' ')) {
      if (lower.includes(s)) return s;
    } else if (toks.some((t) => t.startsWith(s))) return s;
  }
  return null;
}

/** All numbers mentioned in a text, as numbers ("1,5" → 1.5). */
export function numbersInText(text: string): number[] {
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => Number(n.replace(',', '.')));
}

/**
 * Numbers that may legitimately appear given the facts: each number found anywhere in the facts
 * (values and strings) plus common derived forms (rounded, minutes→hours, fraction→percent).
 */
export function allowedNumbersFromFacts(facts: unknown): Set<number> {
  const out = new Set<number>();
  const add = (n: number) => {
    if (!Number.isFinite(n)) return;
    out.add(n);
    out.add(Math.round(n));
    out.add(Math.floor(n));
    out.add(Math.round(n / 60));
    out.add(Math.floor(n / 60));
    out.add(Math.round((n / 60) * 10) / 10);
    out.add(n % 60);
    if (n > 0 && n <= 1) out.add(Math.round(n * 100));
    if (n >= 0 && n <= 100) out.add(100 - Math.round(n)); // "brakuje X%"
  };
  const walk = (v: unknown, key?: string) => {
    if (key === 'avoidRepeating' || key === 'previousReports' || key === 'userId' || key === 'id') return; // not facts
    if (typeof v === 'number') add(v);
    else if (typeof v === 'string') numbersInText(v).forEach(add);
    else if (Array.isArray(v)) v.forEach((x) => walk(x));
    else if (v && typeof v === 'object') Object.entries(v).forEach(([k, x]) => walk(x, k));
  };
  walk(facts);
  return out;
}

export function validateText(text: string, opts: ValidationOptions): ValidationResult {
  const reasons: string[] = [];
  const t = text.trim();
  if (!t) reasons.push('empty');
  if (t.length > opts.maxChars) reasons.push(`too long (${t.length} > ${opts.maxChars} chars)`);

  const slur = containsStem(t, PROVISIONAL_SLURS);
  if (slur) reasons.push(`banned word (${slur})`);
  const sensitive = containsStem(t, PROVISIONAL_SENSITIVE_STEMS);
  if (sensitive) reasons.push(`sensitive topic (${sensitive.trim()})`);
  const leak = containsStem(t, PROVISIONAL_LEAK_STEMS);
  if (leak) reasons.push('mentions prompt/data internals');
  if (opts.forbidCheatingWords) {
    const c = containsStem(t, PROVISIONAL_CHEATING_STEMS);
    if (c) reasons.push('calls someone a cheater (missing data is never cheating)');
  }

  const prof = profanityLevel(t);
  if (prof === 2 && opts.roastLevel < 3) reasons.push('strong profanity above accepted roast level');
  else if (prof === 1 && opts.roastLevel < 2) reasons.push('profanity at roast level 1');

  if (opts.facts !== null) {
    const allowed = allowedNumbersFromFacts(opts.facts);
    const invented = numbersInText(t).filter((n) => n > PROVISIONAL_FREE_NUMBER_MAX && !allowed.has(n));
    if (invented.length) reasons.push(`numbers not present in facts: ${invented.join(', ')} – do not invent stats`);
  }

  for (const s of opts.forbiddenStrings ?? []) {
    if (s && s.length >= 3 && t.toLowerCase().includes(s.toLowerCase())) reasons.push('mentions data that must not be shared');
  }
  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}

/** Light normalisation of model output before validation. */
export function cleanModelText(text: string): string {
  let t = text.trim();
  t = t.replace(/^```[a-z]*\s*|\s*```$/g, '').trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith('„') && t.endsWith('”'))) t = t.slice(1, -1).trim();
  return t;
}

/**
 * Over-long texts: keep whole leading sentences that fit in maxChars (the model often adds one sentence too many).
 * Returns null when not even the first sentence fits or the cut would leave less than half of the limit.
 */
export function trimToSentences(text: string, maxChars: number): string | null {
  const sentences = text.match(/[^.!?…]+(?:[.!?…]+["”»)]?|$)\s*/g) ?? [];
  let out = '';
  for (const s of sentences) {
    if ((out + s).trim().length > maxChars) break;
    out += s;
  }
  out = out.trim();
  return out.length >= maxChars / 2 && out.length < text.trim().length ? out : null;
}

/** Validator reasons rewritten as retry feedback without numbers (numbers make the model count in its output). */
export function feedbackFor(reasons: string[]): string {
  return reasons.map((r) => (r.startsWith('too long') ? 'too long – write a clearly shorter text, at least one sentence less' : r)).join('; ');
}
