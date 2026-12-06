/**
 * PROVISIONAL word lists (stems, lowercase). TODO(spec §21): replace with a real moderation
 * pipeline / reviewed lists. Matching is by token prefix (see output-validator.ts).
 */

/** allowed from roast level 2 */
export const PROVISIONAL_MILD_PROFANITY = ['cholera', 'cholern', 'kurde', 'kurcze', 'dupa', 'dupy', 'dupie', 'dupę', 'psiakrew', 'szlag'];

/** allowed from roast level 3 (substring match – catches prefixed forms like "spierdalaj") */
export const PROVISIONAL_STRONG_PROFANITY = ['kurw', 'chuj', 'huj', 'pierdol', 'pierdal', 'jeb', 'pizd', 'skurw', 'zajeb', 'cipa', 'fiut', 'kutas'];

/** never allowed: slurs and disability/identity insults */
export const PROVISIONAL_SLURS = [
  'pedał', 'pedal', 'ciot', 'czarnuch', 'cwel', 'debil', 'kretyn', 'upośledz', 'uposledz', 'kalek', 'autyst',
  'mongoł', 'mongol', 'downie', 'retard', 'parch', 'żydk', 'cygan', 'ruski', 'pedzio', 'lesb', 'tranzi',
];

/** never allowed: sensitive topics (appearance, body, health, death, self-harm, emotional blackmail) */
export const PROVISIONAL_SENSITIVE_STEMS = [
  'gruby', 'grubas', 'grubi', 'otył', 'tłust', 'brzyd', ' wygląd ', 'wyglądem', 'wyglądzie', 'waga', 'wagę', 'schudn', 'pryszcz', 'łysy',
  'depresj', 'samobój', 'samoboj', 'zabij się', 'powieś', 'umrzyj', 'śmierć', 'choroba', 'chorob', 'nowotw', ' rak ',
  'anoreks', 'bulimi', 'psychiczn', ' leki ', 'szpital', 'niepełnospr', 'wózek', 'trauma', 'rozwód', 'rozwod',
  'nikt cię nie kocha', 'nikt cie nie kocha', 'wstyd dla rodziny', 'przez ciebie umr', 'zawiodłeś rodzin', 'zawiodłaś rodzin',
];

/** phrases suggesting prompt leakage or that missing data is presented as cheating (reports) */
export const PROVISIONAL_LEAK_STEMS = ['data_json', 'system prompt', 'jako ai', 'jako model językowy', 'json'];
export const PROVISIONAL_CHEATING_STEMS = ['oszust', 'oszukuj', 'oszukał', 'oszukal', 'oszukiwa', 'kłamca', 'cheat'];
