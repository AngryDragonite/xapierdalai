/**
 * Code-defined achievement catalogue (spec §5.6, §12 "historia osiągnięć").
 * TODO(spec §12): final list/titles/conditions undecided – provisional sarcastic set.
 * Titles must not attack appearance, health or other sensitive traits (AGENTS.md rule 8).
 */
export interface AchievementDef {
  code: string;
  title: string;
  description: string;
}

export const ACHIEVEMENTS = {
  FIRST_CHECKPOINT: {
    code: 'FIRST_CHECKPOINT',
    title: 'Pierwszy krok (podobno najtrudniejszy)',
    description: 'Zaliczyłeś pierwszy checkpoint. Statystycznie to mógł być przypadek.',
  },
  FIRST_GOAL_COMPLETED: {
    code: 'FIRST_GOAL_COMPLETED',
    title: 'Jednak coś skończyłeś',
    description: 'Pierwszy ukończony cel. Archiwum wymówek jest w szoku.',
  },
  LONG_TERM_GOAL: {
    code: 'LONG_TERM_GOAL',
    title: 'Maraton, nie sprint',
    description: 'Ukończony cel długoterminowy. Nikt tego nie przewidział.',
  },
  STREAK_7: {
    code: 'STREAK_7',
    title: 'Tydzień bez wymówek. Podejrzane.',
    description: 'Streak 7. Ktoś Ci ukradł telefon?',
  },
  STREAK_30: {
    code: 'STREAK_30',
    title: 'Miesiąc dyscypliny. Kim jesteś?',
    description: 'Streak 30. Proszę oddać konto prawowitemu właścicielowi.',
  },
  LEVEL_10: {
    code: 'LEVEL_10',
    title: 'Dwucyfrowy',
    description: 'Poziom 10. Rozgrzewka zakończona, wymówki nie.',
  },
  LEVEL_50: {
    code: 'LEVEL_50',
    title: 'Półmetek (chyba)',
    description: 'Poziom 50. Zaczynamy się martwić, że to na serio.',
  },
  GROUP_REPORT_SURVIVED: {
    code: 'GROUP_REPORT_SURVIVED',
    title: 'Przetrwałem raport kompromitacji',
    description: 'Pierwszy cotygodniowy raport grupowy i nadal masz znajomych.',
  },
  LEGENDARY_PRAISE: {
    code: 'LEGENDARY_PRAISE',
    title: 'Legendarna pochwała',
    description: 'Jedyna szczera pochwała. Treść zobaczysz, gdy na nią zasłużysz.',
  },
} satisfies Record<string, AchievementDef>;

export type AchievementCode = keyof typeof ACHIEVEMENTS;
export const ACHIEVEMENT_LIST: AchievementDef[] = Object.values(ACHIEVEMENTS);
