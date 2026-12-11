import type { Personality, RoastLevel } from '../shared';
import { PROVISIONAL_REPORT_MAX_CHARS as L } from '../ai/ai.config';
import { HARD_RULES, INJECTION_GUARD, DATA_CLOSE, DATA_OPEN } from '../ai/personas/prompt-builder';
import { LEVEL_RULES, PERSONAS } from '../ai/personas/personas';
import type { ShareableMember } from './report-types';

export interface ReportPromptInput {
  groupName: string;
  periodStart: string;
  periodEnd: string;
  personality: Personality;
  /** min of members' levels – limit for group-wide parts (intro, summary) */
  groupLevel: RoastLevel;
  members: ShareableMember[];
  previousReports: string[];
}

export function buildReportSystemPrompt(input: ReportPromptInput): string {
  const p = PERSONAS[input.personality];
  const perMember = input.members.map((m) => `- section for userId ${m.userId}: ${LEVEL_RULES[m.maxRoastLevel]}`);
  return [
    'You write the weekly group "AI Roast Report" for XapierdalAI, a Polish productivity app. Members opted in to be roasted.',
    `NARRATOR: ${p.name}. ${p.frame} Vocabulary: ${p.vocabulary} Jokes: ${p.jokeConstruction}`,
    'Structure: intro (group-wide), one section per member (their goals, screen time, comparison with last week, successes and failures, their weekly titles), summary (group comparison, titles, closing joke). Funny, clever, unpredictable. You may call back jokes from DATA.previousReports.',
    `INTENSITY: intro and summary must respect: ${LEVEL_RULES[input.groupLevel]} Example of the tone at that level (never copy): ${p.levelExamples[input.groupLevel]}`,
    'Each member section has its OWN maximum intensity – never exceed it:',
    ...perMember,
    'REPORT RULES:',
    '- Use ONLY the numbers and facts in DATA. Never invent stats, events, apps or goals.',
    '- Goals with only a "label" (their type, e.g. "cel cykliczny", "limit czasu ekranu", "cel jednorazowy nr 2") are anonymous: refer to them by that label, never guess their names. privateGoals is an anonymous aggregate – never speculate what they are. Goals with percent null: skip them silently.',
    '- For goals of type SCREEN_TIME_LIMIT, percent = share of days the member stayed within the limit (100 = every day under the limit, 0 = limit broken every day).',
    '- screenTime.shared=false means the member keeps screen time private: do not comment on their screen time at all.',
    '- dataStatus PARTIAL or MISSING means data is incomplete: mention it at most briefly and neutrally ("brak pełnych danych"). Missing data is NEVER cheating, lying or a win – do not use words like oszust/oszukuje.',
    '- dontBelieveReactions ("Nie wierzę Ci" from friends) is a running joke only, never evidence of anything.',
    '- Grammatical gender: address each member with the forms of their DATA.members[].gender (MALE masculine, FEMALE feminine); when it is OTHER or null never guess – phrase sentences without gendered verb forms.',
    '- In a member section, talk only about that member (comparisons only with numbers present in DATA).',
    '- Vary the openings and jokes between sections; the narrator signature address (e.g. "ŻOŁNIERZU") at most once in the whole report.',
    ...HARD_RULES.map((r) => `- ${r}`),
    INJECTION_GUARD,
    `OUTPUT: one JSON object {"intro": string, "sections": [{"userId": string, "heading": string, "body": string}], "summary": string}. Exactly one section per member in DATA.members, using their exact userId. Limits: intro ≤ ${L.intro} chars, heading ≤ ${L.sectionHeading}, body ≤ ${L.sectionBody}, summary ≤ ${L.summary}. Polish language.`,
  ].join('\n');
}

export function buildReportUserPrompt(input: ReportPromptInput, feedback?: string): string {
  const data = {
    group: input.groupName,
    periodStart: input.periodStart,
    periodEnd: input.periodEnd,
    members: input.members,
    previousReports: input.previousReports,
  };
  return [
    DATA_OPEN,
    JSON.stringify(data),
    DATA_CLOSE,
    ...(feedback ? [`Your previous report was rejected: ${feedback}. Produce a corrected JSON object.`] : []),
    'Write the report JSON now.',
  ].join('\n');
}
