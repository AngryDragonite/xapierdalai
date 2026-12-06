/**
 * Local Polish copy for Screen Time / Social / Reports (spec §20: local text base allowed).
 * Rule: humor ON TOP of clear info, never instead of it – errors always carry technical details + retry.
 * Kept at roast level ~2 (no profanity) because these are generic UI strings, not AI roasts.
 * TODO(spec §20): make dependent on personality/roast level once mobile-core's copy system exists.
 */
import { ApiError } from '../api/client';
import type { DataCompleteness, ReactionType, RankingType, WeeklyReportDto } from '../shared';

export const copy = {
  common: {
    loading: 'Sprawdzam, czy przypadkiem nie zrobiłeś czegoś produktywnego…',
    retry: 'Ponów',
    cancel: 'Anuluj',
    confirm: 'Potwierdź',
    save: 'Zapisz',
    close: 'Zamknij',
    report: 'Zgłoś treść',
    reportSent: 'Zgłoszenie wysłane. Ktoś to przeczyta. Pewnie.',
    reportReasonDefault: 'Niestosowna treść',
  },
  errors: {
    network: 'Nawet internet ma dziś mniej motywacji niż Ty.',
    rateLimited: 'Zwolnij, kowboju. Limit zaczepek wyczerpany – spróbuj później.',
    notFound: 'Tego tu nie ma. Jak Twojej motywacji.',
    forbidden: 'Nie masz do tego dostępu. Nawet ja się nie wtrącam.',
    generic: 'Coś poszło nie tak. Tym razem to nie Twoja wina. Chyba.',
    technical: (code: string, status: number, message: string) =>
      `Szczegóły: ${code}${status ? ` (HTTP ${status})` : ''} – ${message}`,
  },
  screenTime: {
    title: 'Screen Time',
    ranges: { DAY: 'Dzień', WEEK: 'Tydzień', MONTH: 'Miesiąc' } as Record<'DAY' | 'WEEK' | 'MONTH', string>,
    total: 'Łącznie',
    previous: 'Poprzedni okres',
    noPrevious: 'Brak danych z poprzedniego okresu do porównania.',
    better: (pct: number) => `${pct}% mniej niż poprzednio. Podejrzane, ale niech będzie.`,
    worse: (pct: number) => `${pct}% więcej niż poprzednio. Kciuk na siłowni, mózg na urlopie.`,
    same: 'Tyle samo co poprzednio. Stabilność godna lepszej sprawy.',
    perApp: 'Aplikacje',
    launches: (n: number) => `${n}× uruchomień`,
    launchesUnknown: 'uruchomienia: brak wiarygodnych danych',
    limit: (used: number, limit: number) => `${used} / ${limit} min limitu`,
    noLimit: 'bez limitu',
    exceeded: 'Przekroczone limity',
    editLimits: 'Limity i aplikacje',
    limitLabel: 'Dzienny limit (min, puste = brak)',
    distraction: 'Liczy się jako rozpraszacz',
    distractionHint: 'Ty decydujesz, czy YouTube to nauka czy ucieczka. Ja tylko oceniam.',
    limitsSaved: 'Zapisane. Zobaczymy, ile wytrzymasz.',
    invalidLimit: 'Limit musi być liczbą minut od 1 do 1440 albo pusty.',
    noApps: 'Nie monitorujesz żadnych aplikacji. Wygodne. Dodaj je w ustawieniach trackingu.',
    sync: 'Synchronizuj teraz',
    syncing: 'Liczę Twoje grzechy…',
    syncDone: (n: number) => `Wysłano dane z ${n} dni.`,
    syncNoConsent: 'Tracking wyłączony w ustawieniach prywatności – nic nie wysyłam.',
    syncUnsupported: 'Screen time działa na razie tylko na Androidzie.',
    aiComment: 'Komentarz AI',
    aiFallback: 'Tekst zastępczy – to nie jest analiza Twoich danych.',
    permissionTitle: 'Brak dostępu do statystyk użycia',
    permissionBody:
      'Bez tego nie wiem, ile scrollujesz. Android wymaga ręcznego włączenia „Dostęp do danych o użyciu” dla XapierdalAI. Czytam tylko czasy użycia aplikacji – nigdy treści ani wiadomości.',
    permissionCta: 'Otwórz ustawienia',
    permissionRecheck: 'Sprawdź ponownie',
    zeroIsData: 'To prawdziwe 0 min, nie brak danych. Szok.',
    day: 'dzień',
  },
  completeness: {
    COMPLETE: { label: 'Dane kompletne', explain: 'Mamy dane z całego okresu.' },
    PARTIAL: {
      label: 'Dane częściowe',
      explain: 'Brakuje danych z części okresu (np. telefon nie synchronizował albo Android już je usunął). Wyniki mogą być zaniżone.',
    },
    MISSING: {
      label: 'Brak danych',
      explain: 'Nie mamy żadnych danych z tego okresu. To NIE znaczy 0 minut – po prostu nie wiemy.',
    },
    NO_PERMISSION: {
      label: 'Brak uprawnień',
      explain: 'Dostęp do statystyk użycia jest wyłączony, więc nic nie mierzymy. Brak dostępu ≠ wygrana w rankingu.',
    },
  } as Record<DataCompleteness, { label: string; explain: string }>,
  social: {
    title: 'Społeczność',
    tabs: { friends: 'Znajomi', groups: 'Grupy', feed: 'Aktywność', taunts: 'Zaczepki' },
    addFriendPlaceholder: 'Nazwa użytkownika',
    addFriend: 'Zaproś',
    friendRequested: 'Zaproszenie wysłane. Teraz czekaj jak na odpowiedź od byłej.',
    pendingIn: 'Chcą się z Tobą znać',
    pendingOut: 'Czekasz na odpowiedź',
    friends: 'Znajomi',
    accept: 'Akceptuj',
    remove: 'Usuń',
    block: 'Zablokuj',
    unblock: 'Odblokuj',
    confirmRemove: (u: string) => `Usunąć ${u} ze znajomych?`,
    confirmBlock: (u: string) => `Zablokować ${u}? Nie będzie mógł Cię zaczepiać ani zapraszać.`,
    noFriends: 'Brak znajomych. Introwertyzm level: expert.',
    noFriendsHint: 'Dodaj kogoś po nazwie użytkownika – razem prokrastynuje się raźniej.',
    groups: 'Twoje grupy',
    createGroupPlaceholder: 'Nazwa nowej grupy',
    createGroup: 'Utwórz',
    joinPlaceholder: 'Kod zaproszenia',
    join: 'Dołącz',
    noGroups: 'Zero grup. Samotny wilk czy po prostu nikt nie zaprosił?',
    shareInvite: 'Zaproś',
    inviteMessage: (name: string, code: string) =>
      `Dołącz do mojej grupy „${name}” w XapierdalAI. Kod: ${code}. Zobaczymy, kto tu naprawdę coś robi.`,
    groupCreated: 'Grupa utworzona. Teraz znajdź ofiary… znaczy członków.',
    joined: (name: string) => `Dołączono do „${name}”.`,
    members: (n: number) => `${n} członków`,
    feed: 'Aktywność znajomych',
    noFeed: 'Cisza. Albo nikt nic nie robi, albo nikt nie udostępnia. Obstawiam to pierwsze.',
    loadMore: 'Więcej',
    taunts: 'Otrzymane zaczepki',
    noTaunts: 'Nikt Cię nie zaczepia. Albo jesteś wzorem, albo nikt nie patrzy.',
    markRead: 'Przeczytane',
    aiBadge: 'AI',
    sendTaunt: 'Zaczep',
    tauntTitle: (u: string) => `Zaczep ${u}`,
    tauntAi: 'Niech AI coś wymyśli',
    tauntAiHint: 'AI użyje tylko danych, które ta osoba udostępnia.',
    tauntSent: 'Zaczepka poleciała. Oby zabolało (lekko).',
    tauntRateLimited: 'Limit zaczepek osiągnięty. Nawet hejt wymaga odpoczynku. Spróbuj później.',
    tauntsDisabled: 'Ta osoba nie przyjmuje zaczepek. Szanujemy to (niechętnie).',
    reactions: { RESPECT: 'Szacun', LOL: 'LOL', DONT_BELIEVE: 'Nie wierzę Ci' } as Record<ReactionType, string>,
    dontBelieveNote: '„Nie wierzę Ci” to żart, nie dowód – nie odbiera XP ani miejsca w rankingu.',
    activity: {
      TASK_DONE: (p: { goalTitle?: string; percent?: number }) =>
        p.goalTitle ? `zrobił(a) coś w „${p.goalTitle}”` : p.percent != null ? `ma ${p.percent}% planu` : 'zaliczył(a) zadanie',
      LEVEL_UP: (p: { level?: number; rank?: string }) => `wbił(a) poziom ${p.level ?? '?'}${p.rank ? ` – ${p.rank}` : ''}`,
      STREAK_RECORD: (p: { streak?: number }) => `rekord streaka: ${p.streak ?? '?'} dni`,
      STREAK_LOST: (p: { streak?: number }) => `stracił(a) streak${p.streak ? ` (${p.streak} dni)` : ''}. RIP.`,
      LONG_GOAL_DONE: (p: { goalTitle?: string }) => (p.goalTitle ? `ukończył(a) cel „${p.goalTitle}”` : 'ukończył(a) długoterminowy cel'),
      WEEKLY_REPORT: () => 'raport tygodniowy gotowy',
      ACHIEVEMENT: (p: { achievement?: string }) => `zdobył(a) osiągnięcie${p.achievement ? ` „${p.achievement}”` : ''}`,
    },
  },
  group: {
    members: 'Członkowie',
    roastOptIn: 'roast: tak',
    roastOptOut: 'roast: nie',
    owner: 'właściciel',
    rankings: 'Ranking tygodnia',
    rankingTypes: {
      COMPLETION: '% celów',
      XP: 'XP',
      STREAK: 'Streaki',
      SCREEN_TIME: 'Screen time',
      IMPROVEMENT: 'Poprawa',
    } as Record<RankingType, string>,
    incomplete: 'Niekompletne dane',
    notShared: 'Nie udostępnia',
    noEntries: 'Ranking pusty. Nikt nie walczy – pokój na świecie.',
    mute: 'Wycisz grupę',
    muted: 'Grupa wyciszona',
    leave: 'Opuść grupę',
    confirmLeave: (name: string) => `Na pewno opuścić „${name}”? Twoje dotychczasowe wyniki zostają w historii.`,
    left: 'Opuściłeś grupę. Ucieczka – klasyka.',
    reportUser: 'Zgłoś użytkownika',
    sharedGoals: 'Udostępnione cele',
    sharedScreenTime: 'Udostępniony screen time',
    nothingShared: 'Ta osoba nic nie udostępnia. Tajemnicza. Albo wstydliwa.',
    you: '(Ty)',
  },
  reports: {
    title: 'Raporty tygodniowe',
    all: 'Wszystkie',
    current: 'Ten tydzień',
    status: {
      PENDING: 'Czeka w kolejce. AI jeszcze ostrzy żarty.',
      GENERATING: 'Generuje się. Cierpliwości – kompromitacja wymaga czasu.',
      PUBLISHED: 'Opublikowany',
      FAILED: 'Nie udało się wygenerować raportu. To błąd po naszej stronie, nie Twoja wina (tym razem).',
    } as Record<WeeklyReportDto['status'], string>,
    none: 'Brak raportów. Albo za wcześnie, albo nie masz grupy. Jedno i drugie smutne.',
    individual: 'Raport indywidualny',
    period: (a: string, b: string) => `${a} – ${b}`,
    summary: 'Podsumowanie',
    titles: 'Tytuły tygodnia',
    titlesNote: 'Tytuł tygodniowy wisi przy nicku tylko przez tydzień. To nie ranga – nie ciesz się za bardzo.',
    shareMine: 'Udostępnij mój fragment',
    shareTitle: 'Mój tygodniowy raport kompromitacji',
    shareFooter: 'XapierdalAI · Twoje wymówki. Nasz materiał komediowy.',
    shareFailed: 'Nie udało się przygotować grafiki.',
    noFragment: 'W tym raporcie nie ma Twojej sekcji (np. nie bierzesz udziału w roastach grupowych).',
    reactions: 'Reakcje',
  },
};

/** Human message for any error: humor line + technical details (spec §20). */
export function describeError(e: unknown): { headline: string; details: string } {
  if (e instanceof ApiError) {
    const headline = e.isNetwork
      ? copy.errors.network
      : e.status === 429
        ? copy.errors.rateLimited
        : e.status === 404
          ? copy.errors.notFound
          : e.status === 403
            ? copy.errors.forbidden
            : copy.errors.generic;
    return { headline, details: copy.errors.technical(e.code, e.status, e.message) };
  }
  const msg = e instanceof Error ? e.message : String(e);
  return { headline: copy.errors.generic, details: copy.errors.technical('CLIENT_ERROR', 0, msg) };
}
