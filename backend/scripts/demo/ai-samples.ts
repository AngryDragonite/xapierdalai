/**
 * Generates AI texts on the demo data (run scripts/demo/seed-demo.ts first) and writes them, together with
 * the facts the model got, to docs/prompt-review/probki-<date>-<time>.md for a quality review.
 *
 * - runs the backend as a standalone Nest context with crons disabled (DISABLE_SCHEDULER=1), so it can
 *   run next to `npm run start:dev`;
 * - only demo users (DEMO_DOMAIN) are used; they have no device tokens, so nothing is pushed to phones;
 * - weekly reports of the demo groups for the last full week are deleted and generated again;
 * - when the REPORT provider is xAI and XAI_API_KEY is empty, reports use Anthropic (claude-sonnet-5-5)
 *   in this process only (.env is not changed).
 *
 * Usage (from backend/):
 *   npm run demo:ai
 *   npm run demo:ai -- --only=onboarding,notifications,comments,taunts,reports
 */
import './demo-env'; // must stay first
import { mkdirSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/common/prisma.service';
import { AiService } from '../../src/ai/ai.service';
import { AiContextBuilder } from '../../src/ai/context/context-builder';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { TauntsService } from '../../src/social/taunts.service';
import { ReportGeneratorService } from '../../src/reports/report-generator.service';
import { modelConfigFor } from '../../src/ai/ai.config';
import { periodBounds } from '../../src/common/time';
import { addDays, dayKeyToDate, localParts } from '../../src/notifications/local-time';
import { DEMO_DOMAIN } from './seed-demo';

type Row = { kind: string; trigger: string; text: string; fallback: boolean; tokens?: string };

const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
const sections = (process.argv.find((a) => a.startsWith('--only='))?.slice(7) ?? 'onboarding,notifications,comments,taunts,reports').split(',');

/** Triggers sampled per demo user, with the event facts the real code would attach. */
const TRIGGERS: Record<string, [string, Record<string, unknown> | null][]> = {
  kuba_leniwiec: [
    ['LIMIT_EXCEEDED', { packageName: 'com.instagram.android', label: 'Instagram', usedMinutes: 74, limitMinutes: 60 }],
    ['STREAK_LOST', { streak: 12, goalId: null, scope: 'GLOBAL' }],
    ['NO_PROGRESS', null],
    ['RANDOM_REMINDER', null],
  ],
  'ola.ambitna': [
    ['DEADLINE_SOON', null],
    ['TASK_DONE', { goalTitle: 'Bieganie 20 km tygodniowo' }],
    ['STREAK_AT_RISK', { streak: 18, goalId: null, scope: 'GLOBAL', atRisk: [{ scope: 'GLOBAL', streak: 18 }] }],
    ['LEVEL_UP', { rankChanged: false }],
  ],
  marek_nocny: [
    ['NO_PROGRESS', null],
    ['STATS_WORSENED', null],
    ['LIMIT_EXCEEDED', { packageName: 'com.google.android.youtube', label: 'YouTube', usedMinutes: 88, limitMinutes: 60 }],
    ['RANDOM_REMINDER', null],
  ],
  zuza16: [
    ['LIMIT_EXCEEDED', { packageName: 'com.zhiliaoapp.musically', label: 'TikTok', usedMinutes: 121, limitMinutes: 90 }],
    ['DEADLINE_SOON', null],
    ['NO_PROGRESS', null],
  ],
  piotr_ceo: [
    ['DEADLINE_SOON', null],
    ['LIMIT_EXCEEDED', { goalTitle: 'Facebook max 20 min w pracy', usedMinutes: 41, limitMinutes: 20 }],
    ['STATS_WORSENED', null],
    ['RANDOM_REMINDER', null],
  ],
  ania_zen: [
    ['DAY_PLAN_DONE', { items: 2 }],
    ['TASK_DONE', { goalTitle: 'Joga 3x w tygodniu' }],
    ['LEVEL_UP', { rankChanged: true }],
  ],
};

const TAUNTS: [string, string][] = [
  ['kuba_leniwiec', 'ola.ambitna'],
  ['ola.ambitna', 'kuba_leniwiec'],
  ['piotr_ceo', 'kuba_leniwiec'],
  ['kuba_leniwiec', 'marek_nocny'],
  ['zuza16', 'ania_zen'],
  ['ania_zen', 'marek_nocny'],
];

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  const prisma = app.get(PrismaService, { strict: false });
  const ai = app.get(AiService, { strict: false });
  const contextBuilder = app.get(AiContextBuilder, { strict: false });
  const notifications = app.get(NotificationsService, { strict: false });
  const taunts = app.get(TauntsService, { strict: false });
  const reports = app.get(ReportGeneratorService, { strict: false });

  const now = new Date();
  const lp = localParts(now, 'Europe/Warsaw');
  const short = modelConfigFor('SHORT');
  const report = modelConfigFor('REPORT');
  const out: string[] = [];
  const tokens = { in: 0, out: 0, calls: 0, fallbacks: 0 };
  const count = (i?: number | null, o?: number | null) => {
    tokens.in += i ?? 0;
    tokens.out += o ?? 0;
  };

  out.push(`# Próbki AI – ${lp.dayKey} ${String(Math.floor(lp.minuteOfDay / 60)).padStart(2, '0')}:${String(lp.minuteOfDay % 60).padStart(2, '0')}`);
  out.push('');
  out.push(`Modele: krótkie teksty \`${short.provider}/${short.model}\`, raporty \`${report.provider}/${report.model}\`.`);
  out.push('Dane: fikcyjni użytkownicy z `npm run demo:seed`. ⚠️ = tekst zapasowy (AI nie odpowiedziało albo odpowiedź odrzucona).');
  out.push('');

  try {
    const users = await prisma.user.findMany({
      where: { email: { endsWith: DEMO_DOMAIN } },
      include: { settings: true },
      orderBy: { createdAt: 'asc' },
    });
    if (!users.length) throw new Error('No demo users – run `npm run demo:seed` first.');
    const idOf = new Map(users.map((u) => [u.username, u.id]));
    const nameOf = new Map(users.map((u) => [u.id, u.username]));

    // ── onboarding samples (no user data)
    if (sections.includes('onboarding')) {
      console.log('onboarding samples…');
      out.push('## Próbki z onboardingu (bez danych użytkownika)', '', '| Postać | Poziom | Tekst |', '|---|---|---|');
      for (const personality of ['GRANDMA', 'TRAINER', 'GENERAL'] as const) {
        for (const level of [1, 2, 3, 4, 5] as const) {
          const dto = await ai.sampleRoast(personality, level);
          tokens.calls++;
          if (dto?.isFallback) tokens.fallbacks++;
          out.push(`| ${personality} | ${level} | ${dto ? (dto.isFallback ? '⚠️ ' : '') + esc(dto.content) : '—'} |`);
        }
      }
      out.push('');
    }

    // ── per user: facts, notifications, comments
    if (sections.includes('notifications') || sections.includes('comments')) {
      await prisma.aiMessage.deleteMany({ where: { userId: { in: users.map((u) => u.id) }, kind: { in: ['DASHBOARD_COMMENT', 'SCREEN_TIME_COMMENT'] } } });
      out.push('## Użytkownicy', '');
      for (const u of users) {
        console.log(`${u.username}…`);
        const s = u.settings!;
        const ctx = await contextBuilder.build(u.id, { now });
        const f = ctx?.facts;
        out.push(`### ${u.username} – ${s.personality}, poziom ${s.roastLevel}, ${u.declaredAge ?? '?'} lat`, '');
        if (f) {
          out.push('<details><summary>Dane, które dostaje model</summary>', '');
          out.push(`- godzina ${f.localTime}, poziom ${f.level} (${f.rank}), seria ${f.globalStreak} dni, wpisów postępu dziś: ${f.progressEntriesToday}`);
          for (const g of f.goals) {
            const bits = [g.type, g.progressPercent !== null ? `${g.progressPercent}%` : null, g.limitToday ? `dziś ${g.limitToday.usedMinutes}/${g.limitToday.limitMinutes} min${g.limitToday.exceeded ? ' PRZEKROCZONY' : ''}` : null, g.period ? `dzień ${g.period.day}/${g.period.daysInPeriod} okresu` : null, g.deadlineInDays !== null ? `deadline za ${g.deadlineInDays} dni` : null, g.overdue ? 'PO TERMINIE' : null, g.streak ? `seria ${g.streak}` : null, g.openCheckpoints.length ? `otwarte: ${g.openCheckpoints.join(', ')}` : null];
            out.push(`- cel „${g.title}”: ${bits.filter(Boolean).join(', ')}`);
          }
          if (f.screenTimeToday) {
            const apps = f.screenTimeToday.apps.map((a) => `${a.label} ${a.minutes} min${a.limitMinutes != null ? `/${a.limitMinutes}` : ''}${a.exceeded ? ' ❗' : ''}`);
            out.push(`- ekran dziś (${f.screenTimeToday.completeness}): rozpraszacze ${f.screenTimeToday.distractionMinutes} min – ${apps.join(', ')}`);
          }
          out.push('', '</details>', '');
        }
        const rows: Row[] = [];
        if (sections.includes('notifications')) {
          for (const [trigger, baseEvent] of TRIGGERS[u.username] ?? [['RANDOM_REMINDER', null]]) {
            // LEVEL_UP carries the real (current) level and rank
            let event = trigger === 'LEVEL_UP' && f ? { level: f.level, rank: f.rank, ...baseEvent } : baseEvent;
            // LIMIT_EXCEEDED carries the real usage from the context (as the real trigger would)
            if (trigger === 'LIMIT_EXCEEDED' && f && baseEvent) {
              const app = f.exceededLimits.find((l) => l.label === baseEvent.label);
              const goal = f.goals.find((g) => g.title === baseEvent.goalTitle)?.limitToday;
              const used = app ? { usedMinutes: app.usedMinutes, limitMinutes: app.limitMinutes } : goal ? { usedMinutes: goal.usedMinutes, limitMinutes: goal.limitMinutes } : {};
              event = { ...baseEvent, ...used };
            }
            // generateFor is private – used directly to pass the event facts real triggers carry
            const gen = await (notifications as unknown as { generateFor: (...a: unknown[]) => Promise<{ text: string; model: string | null; isFallback: boolean; inputTokens?: number; outputTokens?: number; personality: string; roastLevel: number } | null> }).generateFor(u.id, trigger, event, now);
            tokens.calls++;
            if (!gen) {
              rows.push({ kind: 'powiadomienie', trigger, text: '— (brak kontekstu)', fallback: false });
              continue;
            }
            if (gen.isFallback) tokens.fallbacks++;
            count(gen.inputTokens, gen.outputTokens);
            // stored like a sent notification, so the next ones see it in avoidRepeating
            await prisma.aiMessage.create({
              data: { userId: u.id, kind: 'NOTIFICATION', trigger, personality: gen.personality as never, roastLevel: gen.roastLevel, content: gen.text, model: gen.model, isFallback: gen.isFallback, scheduledFor: now, sentAt: now, promptTokens: gen.inputTokens, outputTokens: gen.outputTokens },
            });
            rows.push({ kind: 'powiadomienie', trigger: event ? `${trigger} ${esc(JSON.stringify(event))}` : trigger, text: gen.text, fallback: gen.isFallback, tokens: `${gen.inputTokens ?? '?'}/${gen.outputTokens ?? '?'}` });
          }
        }
        if (sections.includes('comments')) {
          for (const kind of ['DASHBOARD_COMMENT', 'SCREEN_TIME_COMMENT'] as const) {
            const dto = await ai.getComment(u.id, kind);
            tokens.calls++;
            if (dto?.isFallback) tokens.fallbacks++;
            const saved = dto ? await prisma.aiMessage.findUnique({ where: { id: dto.id } }) : null;
            count(saved?.promptTokens, saved?.outputTokens);
            rows.push({
              kind: kind === 'DASHBOARD_COMMENT' ? 'komentarz (pulpit)' : 'komentarz (ekran)',
              trigger: '—',
              text: dto?.content ?? '— (brak danych)',
              fallback: !!dto?.isFallback,
              tokens: saved ? `${saved.promptTokens ?? '?'}/${saved.outputTokens ?? '?'}` : undefined,
            });
          }
        }
        out.push('| Rodzaj | Trigger / zdarzenie | Tekst | Tokeny we/wy |', '|---|---|---|---|');
        for (const r of rows) out.push(`| ${r.kind} | ${r.trigger} | ${r.fallback ? '⚠️ ' : ''}${esc(r.text)} | ${r.tokens ?? ''} |`);
        out.push('');
      }
    }

    // ── taunts
    if (sections.includes('taunts')) {
      console.log('taunts…');
      out.push('## Zaczepki (AI, tylko dane udostępnione nadawcy)', '', '| Od | Do | Tekst |', '|---|---|---|');
      for (const [from, to] of TAUNTS) {
        const text = await taunts.generateAiText(idOf.get(from)!, idOf.get(to)!);
        tokens.calls++;
        out.push(`| ${from} | ${to} | ${text ? esc(text) : '⚠️ — (AI odrzucone/niedostępne → w aplikacji poszedłby szablon)'} |`);
      }
      out.push('');
    }

    // ── weekly reports
    if (sections.includes('reports')) {
      const weekStart = addDays(periodBounds('WEEK', lp.dayKey).start, -7);
      out.push(`## Raporty tygodniowe (${weekStart} – ${addDays(weekStart, 6)})`, '');
      const groups = await prisma.group.findMany({ where: { ownerId: { in: users.map((u) => u.id) } }, include: { members: true } });
      for (const g of groups) {
        console.log(`report ${g.name}…`);
        await prisma.weeklyReport.deleteMany({ where: { groupId: g.id, periodStart: dayKeyToDate(weekStart) } });
        await prisma.weeklyTitle.deleteMany({ where: { groupId: g.id, periodStart: dayKeyToDate(weekStart) } });
        await reports.ensureReport(g.id, weekStart);
        const row = await prisma.weeklyReport.findFirst({ where: { groupId: g.id, periodStart: dayKeyToDate(weekStart) } });
        const started = Date.now();
        const result = row ? await reports.runReport(row.id, new Date()) : 'NO_ROW';
        const seconds = Math.round((Date.now() - started) / 1000);
        const done = row ? await prisma.weeklyReport.findUnique({ where: { id: row.id } }) : null;
        const owner = users.find((u) => u.id === g.ownerId);
        const members = g.members.map((m) => nameOf.get(m.userId)).join(', ');
        out.push(`### ${g.name} – narrator ${owner?.settings?.personality}, członkowie: ${members}`, '');
        out.push(`Wynik: **${result}**, model: ${done?.model ?? '—'}, czas: ${seconds} s`, '');
        const content = done?.content as { intro?: string; sections?: { userId: string; heading: string; body: string }[]; summary?: string } | null;
        if (content) {
          if (content.intro) out.push(content.intro, '');
          for (const sct of content.sections ?? []) out.push(`**${sct.heading}** _(${nameOf.get(sct.userId) ?? sct.userId})_`, '', sct.body, '');
          if (content.summary) out.push(`_Podsumowanie:_ ${content.summary}`, '');
        }
        const titles = await prisma.weeklyTitle.findMany({ where: { groupId: g.id, periodStart: dayKeyToDate(weekStart) } });
        if (titles.length) out.push(`Tytuły: ${titles.map((t) => `${nameOf.get(t.userId)} – ${t.code}`).join(', ')}`, '');
      }
    }

    out.push('---', '');
    out.push(`Wywołań krótkich tekstów: ${tokens.calls}, w tym zapasowych: ${tokens.fallbacks}. Tokeny (krótkie, gdzie znane): wejście ${tokens.in}, wyjście ${tokens.out}.`);
  } finally {
    await app.close();
  }

  const dir = resolve(__dirname, '../../../docs/prompt-review');
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, `probki-${lp.dayKey}-${String(Math.floor(lp.minuteOfDay / 60)).padStart(2, '0')}${String(lp.minuteOfDay % 60).padStart(2, '0')}.md`);
  writeFileSync(file, out.join('\n') + '\n', 'utf8');
  console.log(`Saved: ${file}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
