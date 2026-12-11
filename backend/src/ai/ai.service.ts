import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { AiMessage } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import type { AiMessageDto, AiMessageKind, Gender, NotificationTrigger, Personality, RoastLevel } from '../shared';
import { ONBOARDING_SCENARIOS, PROVISIONAL_COMMENT_CACHE_HOURS, PROVISIONAL_MAX_TOKENS, PROVISIONAL_SAMPLE_CACHE_MINUTES } from './ai.config';
import { AiContextBuilder, clampLevel } from './context/context-builder';
import { pickFallback } from './fallbacks';
import { buildSystemPrompt, buildUserPrompt, maxCharsFor } from './personas/prompt-builder';
import { LlmRegistry } from './providers/llm-registry';
import { cleanModelText, feedbackFor, trimToSentences, validateText } from './validation/output-validator';

export interface GenerateTextRequest {
  kind: AiMessageKind;
  personality: Personality;
  roastLevel: RoastLevel;
  trigger: NotificationTrigger | null;
  /** the ONLY data the model sees */
  facts: Record<string, unknown>;
  forbiddenStrings?: string[];
  /** addressee's grammatical gender (taunts: the target) */
  gender?: Gender | null;
}

export interface GeneratedText {
  content: string;
  isFallback: boolean;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
}

/** Fallback comments are reused for a shorter time so a recovered provider is used soon. */
const FALLBACK_CACHE_MINUTES = 15;

export function toAiMessageDto(m: AiMessage): AiMessageDto {
  return {
    id: m.id,
    kind: m.kind as AiMessageKind,
    trigger: (m.trigger as NotificationTrigger | null) ?? null,
    personality: m.personality as Personality,
    roastLevel: clampLevel(m.roastLevel),
    content: m.content,
    isFallback: m.isFallback,
    createdAt: m.createdAt.toISOString(),
  };
}

/** CONTRACT (owner: backend-ai agent). Never throws to callers – falls back to local texts (isFallback=true). */
@Injectable()
export class AiService {
  private readonly log = new Logger('AiService');
  private readonly sampleCache = new Map<string, { dto: AiMessageDto; at: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly llm: LlmRegistry,
    private readonly context: AiContextBuilder,
  ) {}

  /**
   * Core pipeline: prompt → provider (timeout + 1 transient retry) → validate → one regeneration
   * with feedback → otherwise local fallback. Never throws.
   */
  async generateText(req: GenerateTextRequest): Promise<GeneratedText> {
    const fallback = (): GeneratedText => ({
      content: pickFallback(req.personality, req.roastLevel, req.kind, req.trigger),
      isFallback: true,
      model: null,
      inputTokens: null,
      outputTokens: null,
    });
    try {
      const system = buildSystemPrompt(req.personality, req.roastLevel, req.kind, req.gender ?? null);
      let feedback: string | undefined;
      let inTok = 0;
      let outTok = 0;
      for (let attempt = 0; attempt < 2; attempt++) {
        const res = await this.llm.complete('SHORT', {
          system,
          user: buildUserPrompt(req.facts, req.trigger, feedback),
          maxTokens: PROVISIONAL_MAX_TOKENS.SHORT,
        });
        inTok += res.inputTokens;
        outTok += res.outputTokens;
        const text = cleanModelText(res.text);
        const opts = { roastLevel: req.roastLevel, maxChars: maxCharsFor(req.kind), facts: req.facts, forbiddenStrings: req.forbiddenStrings };
        const v = validateText(text, opts);
        if (v.ok) return { content: text, isFallback: false, model: res.model, inputTokens: inTok, outputTokens: outTok };
        // only too long → keep the leading whole sentences if they pass on their own (cheaper than regenerating)
        const trimmed = v.reasons.every((r) => r.startsWith('too long')) ? trimToSentences(text, opts.maxChars) : null;
        if (trimmed && validateText(trimmed, opts).ok) {
          return { content: trimmed, isFallback: false, model: res.model, inputTokens: inTok, outputTokens: outTok };
        }
        feedback = feedbackFor(v.reasons);
        this.log.warn(`AI output rejected (${req.kind}, attempt ${attempt + 1}): ${feedback}`);
      }
      return { ...fallback(), inputTokens: inTok, outputTokens: outTok };
    } catch (e) {
      this.log.warn(`AI unavailable for ${req.kind}: ${(e as Error).message} – using fallback`);
      return fallback();
    }
  }

  /** Latest or freshly generated comment for dashboard / screen time screen. May return null (no data). */
  async getComment(userId: string, kind: Extract<AiMessageKind, 'DASHBOARD_COMMENT' | 'SCREEN_TIME_COMMENT'>): Promise<AiMessageDto | null> {
    try {
      const profile = await this.context.loadProfile(userId);
      if (!profile) return null;
      const now = Date.now();
      const cached = await this.prisma.aiMessage.findFirst({
        where: { userId, kind, createdAt: { gte: new Date(now - PROVISIONAL_COMMENT_CACHE_HOURS * 3_600_000) } },
        orderBy: { createdAt: 'desc' },
      });
      if (
        cached &&
        cached.personality === profile.personality &&
        cached.roastLevel === profile.roastLevel &&
        (!cached.isFallback || now - cached.createdAt.getTime() < FALLBACK_CACHE_MINUTES * 60_000)
      ) {
        return toAiMessageDto(cached);
      }

      const ctx = await this.context.build(userId);
      if (!ctx) return null;
      const f = ctx.facts;
      let facts: Record<string, unknown>;
      if (kind === 'SCREEN_TIME_COMMENT') {
        if (!f.screenTimeToday) return null;
        facts = { localTime: f.localTime, screenTimeToday: f.screenTimeToday, exceededLimits: f.exceededLimits, avoidRepeating: f.avoidRepeating };
      } else {
        facts = { ...f };
      }
      const gen = await this.generateText({
        kind,
        personality: profile.personality,
        roastLevel: profile.roastLevel,
        trigger: null,
        facts,
        forbiddenStrings: ctx.forbiddenStrings,
        gender: profile.gender,
      });
      const saved = await this.prisma.aiMessage.create({
        data: {
          userId,
          kind,
          personality: profile.personality,
          roastLevel: profile.roastLevel,
          content: gen.content,
          model: gen.model,
          isFallback: gen.isFallback,
          sentAt: new Date(),
          promptTokens: gen.inputTokens,
          outputTokens: gen.outputTokens,
        },
      });
      return toAiMessageDto(saved);
    } catch (e) {
      this.log.error(`getComment failed: ${(e as Error).message}`);
      return null;
    }
  }

  /** Onboarding sample roast – no user data involved. Cached per personality×level (public endpoint). */
  async sampleRoast(personality: Personality, level: RoastLevel): Promise<AiMessageDto | null> {
    try {
      const key = `${personality}:${level}`;
      const hit = this.sampleCache.get(key);
      if (hit && Date.now() - hit.at < PROVISIONAL_SAMPLE_CACHE_MINUTES * 60_000) return hit.dto;
      const scenario = ONBOARDING_SCENARIOS[Math.floor(Math.random() * ONBOARDING_SCENARIOS.length)];
      const gen = await this.generateText({ kind: 'ONBOARDING_SAMPLE', personality, roastLevel: level, trigger: null, facts: { scenario } });
      const dto: AiMessageDto = {
        id: randomUUID(),
        kind: 'ONBOARDING_SAMPLE',
        trigger: null,
        personality,
        roastLevel: level,
        content: gen.content,
        isFallback: gen.isFallback,
        createdAt: new Date().toISOString(),
      };
      if (!gen.isFallback) this.sampleCache.set(key, { dto, at: Date.now() });
      return dto;
    } catch (e) {
      this.log.error(`sampleRoast failed: ${(e as Error).message}`);
      return null;
    }
  }

  /**
   * AI taunt from one friend to another using ONLY data the target shares with the sender.
   * Intensity = min(sender's level, target's accepted level). Returns null when AI is unavailable or
   * output was rejected – the caller (social) then uses a predefined template.
   */
  async generateTaunt(fromUserId: string, toUserId: string, sharedFacts: Record<string, unknown>): Promise<string | null> {
    try {
      const [from, to] = await Promise.all([this.context.loadProfile(fromUserId), this.context.loadProfile(toUserId)]);
      if (!from || !to) return null;
      const level = Math.min(from.roastLevel, to.roastLevel) as RoastLevel;
      const gen = await this.generateText({
        kind: 'TAUNT',
        personality: from.personality,
        roastLevel: level,
        trigger: null,
        facts: { target: sharedFacts },
        gender: to.gender,
      });
      if (gen.isFallback) return null;
      await this.prisma.aiMessage.create({
        data: {
          userId: fromUserId,
          kind: 'TAUNT',
          personality: from.personality,
          roastLevel: level,
          content: gen.content,
          model: gen.model,
          isFallback: false,
          sentAt: new Date(),
          promptTokens: gen.inputTokens,
          outputTokens: gen.outputTokens,
        },
      });
      return gen.content;
    } catch (e) {
      this.log.error(`generateTaunt failed: ${(e as Error).message}`);
      return null;
    }
  }

  /** Notification history (GET /ai/messages). */
  async listMessages(userId: string, limit = 30): Promise<AiMessageDto[]> {
    const rows = await this.prisma.aiMessage.findMany({
      where: { userId, kind: 'NOTIFICATION', sentAt: { not: null } },
      orderBy: { sentAt: 'desc' },
      take: Math.min(Math.max(1, limit), 100),
    });
    return rows.map(toAiMessageDto);
  }
}
