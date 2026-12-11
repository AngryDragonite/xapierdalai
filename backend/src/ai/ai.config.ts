/**
 * Provisional AI configuration (owner: backend-ai). Every value here is a placeholder for an
 * undecided business rule – see docs/todo/backend-ai.md. Model ids/providers come from env and are
 * read at call time (changeable by env + restart, no rebuild).
 */
import type { AiMessageKind } from '../shared';

export type AiUseCase = 'SHORT' | 'REPORT';

// TODO(spec §2): confirm model ids, availability and prices. Defaults mirror backend/.env.example.
export const PROVISIONAL_DEFAULT_MODELS: Record<AiUseCase, { provider: string; model: string }> = {
  SHORT: { provider: 'anthropic', model: 'claude-haiku-5-5' },
  REPORT: { provider: 'xai', model: 'grok-4.7' },
};

export function modelConfigFor(useCase: AiUseCase, env: NodeJS.ProcessEnv = process.env): { provider: string; model: string } {
  const d = PROVISIONAL_DEFAULT_MODELS[useCase];
  const provider = (useCase === 'SHORT' ? env.AI_PROVIDER_SHORT : env.AI_PROVIDER_REPORT) || d.provider;
  const model = (useCase === 'SHORT' ? env.AI_MODEL_SHORT : env.AI_MODEL_REPORT) || d.model;
  return { provider: provider.toLowerCase(), model };
}

/** Request timeouts (ms). TODO(spec §2/§23): tune after measuring real latencies. */
export const PROVISIONAL_TIMEOUT_MS: Record<AiUseCase, number> = { SHORT: 15_000, REPORT: 90_000 };
/** Number of retries on transient provider errors (timeouts, 429, 5xx). Spec asks for one. */
export const AI_TRANSIENT_RETRIES = 1;

/** max_tokens per use case. SHORT leaves room for the model's (adaptive) thinking. TODO(spec §2): tune cost. */
export const PROVISIONAL_MAX_TOKENS: Record<AiUseCase, number> = { SHORT: 1024, REPORT: 8000 };

/** Hard output length limits in characters. TODO(spec §9/§17): final lengths undecided. */
export const PROVISIONAL_MAX_CHARS: Record<AiMessageKind, number> = {
  NOTIFICATION: 180,
  DASHBOARD_COMMENT: 280,
  SCREEN_TIME_COMMENT: 280,
  TAUNT: 160,
  ONBOARDING_SAMPLE: 220,
};
export const PROVISIONAL_REPORT_MAX_CHARS = { intro: 600, sectionHeading: 80, sectionBody: 900, summary: 600 };

/** Reuse a dashboard / screen-time comment younger than this. TODO(spec §5.1/§9): undecided. */
export const PROVISIONAL_COMMENT_CACHE_HOURS = 3;
/** Onboarding samples are cached per personality×level (public endpoint – cost protection). TODO(spec §4). */
export const PROVISIONAL_SAMPLE_CACHE_MINUTES = 60;
/** How many previous messages are passed to the model to avoid repetition. TODO(spec §9). */
export const PROVISIONAL_RECENT_MESSAGES_IN_CONTEXT = 3;
/** Deadlines closer than this are "upcoming" in the AI context. TODO(spec §9). */
export const PROVISIONAL_UPCOMING_DEADLINE_DAYS = 3;

/** Hypothetical situations for onboarding samples (picked at random, so samples do not all sound alike). TODO(spec §4): wording. */
export const ONBOARDING_SCENARIOS = [
  'nauka do egzaminu odkładana na wieczór',
  'plan treningowy, który kończy się na kupnie karnetu',
  'projekt w pracy, który od tygodnia „prawie się zaczyna”',
  'sprzątanie mieszkania przegrywające z serialem',
  'książka czytana od miesiąca na tej samej stronie',
  'nauka języka, która skończyła się na pobraniu aplikacji',
  'wczesne wstawanie przegrywające z przyciskiem drzemki',
  '„tylko pięć minut” na TikToku przed spaniem',
];
