import type { Personality, RoastLevel } from '../shared';

/** TODO(spec §7): final names, looks, catchphrases of the characters are undecided – provisional. */
export const PERSONALITY_INFO: Record<Personality, { name: string; tagline: string; sample: string }> = {
  GRANDMA: {
    name: 'Zawiedziona Babcia',
    tagline: 'Pasywna agresja, ironia i udawane rozczarowanie.',
    sample: 'Nie przejmuj się mną, kochanie. Oglądaj dalej te filmiki. Nauka najwyraźniej poczeka do emerytury.',
  },
  TRAINER: {
    name: 'Wściekły Trener',
    tagline: 'Krótkie polecenia, mocny sarkazm, zero litości dla wymówek.',
    sample: 'Twój kciuk zrobił dziś porządny trening. Szkoda, że mózg miał dzień regeneracji.',
  },
  GENERAL: {
    name: 'Bezwzględny Generał',
    tagline: 'Cele to operacje, rozpraszacze to wróg. Rozkaz to rozkaz.',
    sample: 'ŻOŁNIERZU! Wróg przejął trzy godziny Twojego dnia. Wróg nazywa się Instagram. Natychmiast rozpocząć kontrofensywę.',
  },
};

/** TODO(spec §8): level names are provisional (taken from the spec draft). */
export const ROAST_LEVEL_INFO: Record<RoastLevel, { name: string; description: string }> = {
  1: { name: 'Delikatna uszczypliwość', description: 'Bez wulgaryzmów, lekka ironia.' },
  2: { name: 'Pasywna agresja', description: 'Wyraźny sarkazm, sporadyczne łagodne przekleństwa.' },
  3: { name: 'Opierdol', description: 'Polecenia, naturalne wulgaryzmy, odniesienia do statystyk.' },
  4: { name: 'Bez litości', description: 'Mocniejsze wulgaryzmy, kreatywne roasty, absurdalne metafory.' },
  5: { name: 'Totalna anihilacja', description: 'Najbardziej kreatywny, spersonalizowany, powracające żarty.' },
};

/** Fallback sample roasts when GET /onboarding/sample-roast fails (local text, NOT an analysis). */
export const LOCAL_SAMPLE_ROASTS: Record<Personality, Record<'L1' | 'L23' | 'L45', string>> = {
  GRANDMA: {
    L1: 'Nie przejmuj się mną, kochanie. Oglądaj dalej te filmiki. Nauka najwyraźniej poczeka do emerytury.',
    L23: 'Babcia nic nie mówi. Babcia tylko zauważa, że plan na dziś wciąż wygląda jak nowy. Nieużywany.',
    L45: 'Kochanie, Twoje wymówki są tak dopracowane, że do cholery, mógłbyś je wydać jako książkę. Szkoda, że cele nie.',
  },
  TRAINER: {
    L1: 'Twój kciuk zrobił dziś porządny trening. Szkoda, że mózg miał dzień regeneracji.',
    L23: 'Plan dnia leży jak sztanga po pierwszym dniu karnetu. Podnieś go, mięczaku.',
    L45: 'Kurwa, Twoja kanapa ma więcej wyciśniętych godzin niż Ty powtórzeń. Ruszaj dupę.',
  },
  GENERAL: {
    L1: 'Żołnierzu! Wróg przejął część Twojego dnia. Natychmiast rozpocząć kontrofensywę.',
    L23: 'ŻOŁNIERZU! Wróg przejął trzy godziny Twojego dnia. Wróg nazywa się Instagram. Kontrofensywa, natychmiast!',
    L45: 'ŻOŁNIERZU, kurwa mać! Wróg okupuje Twój telefon, a Ty mu jeszcze robisz herbatę. Do szeregu!',
  },
};
