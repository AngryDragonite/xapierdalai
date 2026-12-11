/**
 * "Tryb z cenzurą": strong profanity is partly starred ("k*rwa", "ch*j"), never removed – the joke still
 * lands, only a letter or two is hidden. Mild words (cholera, kurde, dupa) stay as they are.
 *
 * Stems mirror PROVISIONAL_STRONG_PROFANITY in backend/src/ai/validation/word-lists.ts (+ "kurew"; substring match,
 * so prefixed forms like "spierdalaj" or "zajebisty" are caught too). Keep both lists in sync.
 */
export const STRONG_PROFANITY_STEMS = ['kurw', 'kurew', 'chuj', 'huj', 'pierdol', 'pierdal', 'jeb', 'pizd', 'cipa', 'fiut', 'kutas'];

const WORD = /[A-Za-zÀ-ſ]+/g;
const VOWEL = /[aeiouyąęóAEIOUYĄĘÓ]/;

/** Stars the first vowel (after the first letter) of every profanity stem found in the word. */
function censorWord(word: string): string {
  const lower = word.toLowerCase();
  const chars = word.split('');
  let changed = false;
  for (const stem of STRONG_PROFANITY_STEMS) {
    let at = lower.indexOf(stem);
    while (at !== -1) {
      for (let i = at + 1; i < at + stem.length; i++) {
        if (VOWEL.test(chars[i])) {
          chars[i] = '*';
          changed = true;
          break;
        }
      }
      at = lower.indexOf(stem, at + stem.length);
    }
  }
  return changed ? chars.join('') : word;
}

export function censor(text: string): string {
  return text.replace(WORD, censorWord);
}
