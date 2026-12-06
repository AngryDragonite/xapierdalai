/** Provisional notification rules (owner: backend-ai). See docs/todo/backend-ai.md. */
import type { NotificationTrigger, Personality } from '../shared';

/** TODO(spec §9): trigger priorities undecided. Higher = picked first at a planned slot. */
export const PROVISIONAL_TRIGGER_PRIORITY: Record<NotificationTrigger, number> = {
  LIMIT_EXCEEDED: 90,
  STREAK_LOST: 85,
  STREAK_AT_RISK: 80,
  DEADLINE_SOON: 70,
  DAY_PLAN_DONE: 65,
  LEVEL_UP: 60,
  STATS_WORSENED: 50,
  NO_PROGRESS: 40,
  TASK_DONE: 30,
  OTHER: 20,
  RANDOM_REMINDER: 0,
};

/**
 * TODO(spec §9): which events notify immediately vs wait for the next planned slot.
 * IMMEDIATE events consume the daily budget (cancelling a planned slot if needed).
 */
export const PROVISIONAL_TRIGGER_MODE: Record<NotificationTrigger, 'IMMEDIATE' | 'PENDING'> = {
  LIMIT_EXCEEDED: 'IMMEDIATE',
  STREAK_AT_RISK: 'IMMEDIATE',
  STREAK_LOST: 'IMMEDIATE',
  DAY_PLAN_DONE: 'IMMEDIATE',
  LEVEL_UP: 'IMMEDIATE',
  TASK_DONE: 'PENDING',
  NO_PROGRESS: 'PENDING',
  DEADLINE_SOON: 'PENDING',
  STATS_WORSENED: 'PENDING',
  OTHER: 'PENDING',
  RANDOM_REMINDER: 'PENDING',
};

/** Triggers about goals – suppressed on whole rest days (spec §9). */
export const GOAL_RELATED_TRIGGERS: NotificationTrigger[] = ['NO_PROGRESS', 'DEADLINE_SOON', 'STREAK_AT_RISK', 'STREAK_LOST', 'TASK_DONE', 'DAY_PLAN_DONE'];

/** Planner cron cadence. TODO(spec §9): planning algorithm undecided. */
export const PLANNER_CRON = '0 */5 * * * *';
/** A slot older than this (e.g. server was down) is dropped instead of sent late. */
export const PROVISIONAL_SLOT_MAX_LATENESS_MIN = 60;
/** Derived triggers: NO_PROGRESS after this local minute, STREAK_AT_RISK after that one. TODO(spec §9/§13). */
export const PROVISIONAL_NO_PROGRESS_AFTER_MIN = 15 * 60;
export const PROVISIONAL_STREAK_RISK_AFTER_MIN = 18 * 60;
export const PROVISIONAL_DEADLINE_SOON_DAYS = 1;

/** TODO(spec §9/§15): social push limit undecided. Per user per local day, in-memory. */
export const PROVISIONAL_SOCIAL_PUSH_DAILY_LIMIT = 10;

/** TODO(spec §7): character display names undecided. */
export const PROVISIONAL_PUSH_TITLE: Record<Personality, string> = {
  GRANDMA: 'Babcia',
  TRAINER: 'Trener',
  GENERAL: 'Generał',
};

/** Internal AiMessage.kind values (not part of the shared AiMessageKind). */
export const KIND_SLOT = 'NOTIFICATION_SLOT';
export const KIND_SENDING = 'NOTIFICATION_SENDING';
