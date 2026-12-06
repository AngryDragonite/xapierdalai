import type { RoastLevel } from '../shared';
import { PROVISIONAL_REPORT_MAX_CHARS as L } from '../ai/ai.config';
import { validateText } from '../ai/validation/output-validator';
import type { ReportContent, ShareableMember } from './report-types';

export function parseReportJson(text: string): ReportContent | null {
  let t = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  t = t.slice(start, end + 1);
  try {
    const o = JSON.parse(t) as Partial<ReportContent>;
    if (typeof o.intro !== 'string' || typeof o.summary !== 'string' || !Array.isArray(o.sections)) return null;
    const sections = o.sections.filter(
      (s): s is ReportContent['sections'][number] =>
        !!s && typeof s.userId === 'string' && typeof s.heading === 'string' && typeof s.body === 'string',
    );
    if (sections.length !== o.sections.length) return null;
    return { intro: o.intro.trim(), sections: sections.map((s) => ({ userId: s.userId, heading: s.heading.trim(), body: s.body.trim() })), summary: o.summary.trim() };
  } catch {
    return null;
  }
}

export interface ReportValidationContext {
  members: ShareableMember[];
  groupLevel: RoastLevel;
  /** the exact DATA object that was sent to the model (numbers must come from it) */
  facts: unknown;
  /** titles of non-shared goals etc. – must never appear */
  privateStrings: string[];
}

export function validateReport(content: ReportContent, ctx: ReportValidationContext): string[] {
  const reasons: string[] = [];
  const byId = new Map(ctx.members.map((m) => [m.userId, m]));
  const seen = new Set<string>();
  for (const s of content.sections) {
    const m = byId.get(s.userId);
    if (!m) {
      reasons.push(`section for unknown userId ${s.userId}`);
      continue;
    }
    if (seen.has(s.userId)) reasons.push(`duplicate section for ${s.userId}`);
    seen.add(s.userId);
    const common = { facts: ctx.facts, forbiddenStrings: ctx.privateStrings, forbidCheatingWords: true, roastLevel: m.maxRoastLevel };
    const h = validateText(s.heading, { ...common, maxChars: L.sectionHeading });
    const b = validateText(s.body, { ...common, maxChars: L.sectionBody });
    for (const r of [...h.reasons, ...b.reasons]) reasons.push(`section ${m.username}: ${r}`);
  }
  for (const m of ctx.members) if (!seen.has(m.userId)) reasons.push(`missing section for userId ${m.userId}`);
  const groupOpts = { facts: ctx.facts, forbiddenStrings: ctx.privateStrings, forbidCheatingWords: true, roastLevel: ctx.groupLevel };
  for (const r of validateText(content.intro, { ...groupOpts, maxChars: L.intro }).reasons) reasons.push(`intro: ${r}`);
  for (const r of validateText(content.summary, { ...groupOpts, maxChars: L.summary }).reasons) reasons.push(`summary: ${r}`);
  return [...new Set(reasons)];
}
