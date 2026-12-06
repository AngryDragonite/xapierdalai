import type { Personality } from '../shared';

/**
 * SERVER-ONLY. Sincere legendary praise texts (spec §14). These strings must NEVER be returned by any
 * endpoint or sent to any client before the user unlocks the praise. Only GamificationService reads this
 * file, and only inside the conditional "unlock once" update; afterwards the text is served from
 * UserStats.legendaryPraiseMessage (the copy that was actually granted).
 *
 * TODO(spec §14): final copy undecided – provisional texts. GENERAL uses the example from the spec.
 */
export const LEGENDARY_PRAISE_TEXTS: Record<Personality, string> = {
  GRANDMA:
    'Kochanie. Tym razem bez ironii. Jestem z Ciebie naprawdę dumna. Wiedziałam, że potrafisz – po prostu musiałeś sam to sobie udowodnić. Zrób sobie herbatę. Zasłużyłeś.',
  TRAINER:
    'Stop. Bez krzyku, bez sarkazmu. Odwaliłeś kawał prawdziwej roboty i każdy powtórzony dzień się liczył. Jestem pod wrażeniem. Szacunek. Serio.',
  GENERAL:
    'Żołnierzu. Misja zakończona sukcesem. Po raz pierwszy nie mam żadnych uwag. To był zaszczyt służyć razem z Tobą. Spocznij.',
};
