/**
 * Env tweaks for scripts/demo/ai-samples.ts – imported BEFORE the app modules (CommonJS imports run in order).
 * - DISABLE_SCHEDULER=1: no crons in the script process (the dev server already runs them);
 * - no XAI_API_KEY while reports are set to xAI → Anthropic Sonnet for this process only (.env untouched).
 */
import 'dotenv/config';

process.env.DISABLE_SCHEDULER = '1';
if ((process.env.AI_PROVIDER_REPORT || 'xai').toLowerCase() === 'xai' && !process.env.XAI_API_KEY) {
  process.env.AI_PROVIDER_REPORT = 'anthropic';
  process.env.AI_MODEL_REPORT = 'claude-sonnet-5-5';
  console.log('XAI_API_KEY is empty – reports use anthropic/claude-sonnet-5-5 in this run.');
}
