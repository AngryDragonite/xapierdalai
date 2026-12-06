/**
 * Local fallback texts (spec §9, §23): used when AI is unavailable, fails or produces invalid output.
 * They are generic and HONEST – no numbers, no claims about the user's data. isFallback=true.
 * LOW band (levels 1–2) contains no profanity at all; MID = level 3; HIGH = levels 4–5.
 * TODO(spec §20): final copy / local text base undecided.
 */
import type { AiMessageKind, NotificationTrigger, Personality, RoastLevel } from '../shared';
import { levelBand } from './personas/personas';

export type FallbackGroup = 'REMINDER' | 'LIMIT' | 'STREAK' | 'DONE' | 'COMMENT' | 'TAUNT' | 'SAMPLE';
type Band = 'LOW' | 'MID' | 'HIGH';

export const FALLBACKS: Record<Personality, Record<FallbackGroup, Record<Band, string[]>>> = {
  GRANDMA: {
    REMINDER: {
      LOW: ['Kochanie, nie chcę przeszkadzać. Tylko przypominam, że cele same się nie zrobią. Ale co ja tam wiem.', 'Babcia tylko pyta, czy dziś też planujesz „od jutra”. Herbata stygnie, cele też.'],
      MID: ['Złotko, nie wiem, co dziś robiłeś, ale mam przeczucie, że nie to, co trzeba. Do roboty, kurde.'],
      HIGH: ['Dziecko, nawet nie muszę sprawdzać. Babcia czuje w kościach, że cele leżą, a Ty leżysz obok nich, do cholery.'],
    },
    LIMIT: {
      LOW: ['Kochanie, limit przekroczony. Nie przejmuj się mną, przewijaj dalej. Ja tu tylko posiedzę.'],
      MID: ['Złotko, limit pękł. Babcia nic nie mówi. Babcia tylko głośno wzdycha, kurde.'],
      HIGH: ['Limit przekroczony, dziecko. Ten telefon widzi Cię częściej niż Twoje cele, cholera jasna.'],
    },
    STREAK: {
      LOW: ['Kochanie, Twoja seria coś słabnie. Ale nie, nie przejmuj się babcią.'],
      MID: ['Seria się chwieje, złotko. Babcia już szykuje chusteczkę. Ruszże się, kurde.'],
      HIGH: ['Dziecko, ta seria była dłuższa niż Twoja motywacja. Ratuj ją, do cholery, zanim babcia się obrazi.'],
    },
    DONE: {
      LOW: ['No proszę. Zrobione. Aż sprawdzę, czy to na pewno Ty, kochanie.'],
      MID: ['Zrobione? Kurde, babcia musi usiąść. Nie przyzwyczajaj mnie do takich rzeczy.'],
      HIGH: ['Zrobione. Babcia jest w szoku. Nie myśl, że teraz będą pierogi za każdym razem, cholera.'],
    },
    COMMENT: {
      LOW: ['Babcia nie ma dziś Twoich statystyk pod ręką. Ale wierzy, że coś zrobisz. Kiedyś.'],
      MID: ['Nie mam teraz danych, złotko. Ale znam Cię i to mi niestety wystarczy, kurde.'],
      HIGH: ['Danych dziś nie widzę, dziecko. Ale babcia ma intuicję i ta intuicja wzdycha, cholera.'],
    },
    TAUNT: {
      LOW: ['Halo, kochanie, żyjesz? Cele pytają o Ciebie.'],
      MID: ['Złotko, cele same się nie zrobią. Nawet babcia to wie, kurde.'],
      HIGH: ['Dziecko, Twoje cele wysłały już list z prośbą o kontakt, cholera.'],
    },
    SAMPLE: {
      LOW: ['Wyobraź sobie, że planujesz naukę, a oglądasz filmiki. Nie przejmuj się mną, kochanie. Nauka poczeka do emerytury.'],
      MID: ['Załóżmy, że miałeś dziś biegać. Ale kanapa była taka wygodna, prawda, złotko? Kurde, babcia rozumie. Babcia tylko wzdycha.'],
      HIGH: ['Wyobraź sobie, że cel na dziś leży odłogiem. Babcia nic nie mówi. Babcia tylko pisze testament motywacji, cholera jasna.'],
    },
  },
  TRAINER: {
    REMINDER: {
      LOW: ['Rozgrzewka skończona dawno temu. Czas na pierwszą serię. Bez wymówek.', 'Cel sam się nie zrobi. Wstajesz i robisz jedno powtórzenie. Teraz.'],
      MID: ['Nie mam dziś Twoich liczb, ale mam przeczucie, że ćwiczysz głównie kciuk. Dawaj, kurwa, do roboty.'],
      HIGH: ['Słuchaj, nie wiem, co dziś robiłeś, ale założę się, że nie to. Rusz dupę i zrób jedną serię, do kurwy nędzy.'],
    },
    LIMIT: {
      LOW: ['Limit przekroczony. Kciuk ma dziś lepszą formę niż mózg. Odłóż telefon i jedna seria celu.'],
      MID: ['Limit pękł. Kciuk zrobił maraton, a cel nawet rozgrzewki. Odłóż to, kurwa, i do roboty.'],
      HIGH: ['Limit przekroczony. Gratuluję, scrollowanie to jedyny sport, w którym idziesz na rekord. Odkładaj to, do chuja.'],
    },
    STREAK: {
      LOW: ['Seria jest zagrożona. Jedno powtórzenie i ją ratujesz. Ruchy.'],
      MID: ['Seria wisi na włosku. Nie po to trenowaliśmy, żeby teraz odpuścić, kurwa.'],
      HIGH: ['Seria leży na macie i prosi o pomoc. Wstawaj, kurwa, zanim ogłoszę ją martwą.'],
    },
    DONE: {
      LOW: ['Zrobione. Nie przyzwyczajaj się do tego, że zauważam. Następna seria.'],
      MID: ['O kurde. Jednak umiesz. Nie przyzwyczajaj się do tego komentarza.'],
      HIGH: ['No kurwa. Zrobione. Jestem w szoku, ale nie dostaniesz ode mnie oklasków. Następna seria.'],
    },
    COMMENT: {
      LOW: ['Nie mam teraz Twoich danych. Ale wiem jedno: rozgrzewka nie trwa cały dzień.'],
      MID: ['Danych dziś brak, więc nie będę zgadywał. Ale wymówki znam na pamięć, kurwa.'],
      HIGH: ['Nie widzę dziś statystyk. Za to widzę wymówki z kilometra. Do roboty, kurwa.'],
    },
    TAUNT: {
      LOW: ['Halo, żyjesz? Trening celów czeka.'],
      MID: ['Cel sam się nie zrobi, mistrzu. Rusz się, kurde.'],
      HIGH: ['Twoje cele ćwiczą cierpliwość, a Ty ćwiczysz chyba tylko kciuk, kurwa.'],
    },
    SAMPLE: {
      LOW: ['Wyobraź sobie, że Twój kciuk zrobił dziś porządny trening. Szkoda, że mózg miał dzień regeneracji.'],
      MID: ['Załóżmy, że miałeś zrobić trening, a zrobiłeś przegląd memów. Świetnie. Kciuk w formie, reszta na L4, kurwa.'],
      HIGH: ['Wyobraź sobie, że Twoja jedyna seria dzisiaj to seria odcinków. Gratulacje, kurwa, mistrz świata w siedzeniu.'],
    },
  },
  GENERAL: {
    REMINDER: {
      LOW: ['ŻOŁNIERZU! Operacja na dziś czeka na rozpoczęcie. Wykonać.', 'ŻOŁNIERZU! Raport o postępach misji ma być pozytywny. Do działania.'],
      MID: ['ŻOŁNIERZU! Nie mam raportu z frontu, ale cisza w eterze mnie niepokoi. Ruszać się, kurwa.'],
      HIGH: ['ŻOŁNIERZU! Brak meldunku z misji. Zakładam dezercję na kanapę. Kontrofensywa natychmiast, do kurwy nędzy.'],
    },
    LIMIT: {
      LOW: ['ŻOŁNIERZU! Wróg przekroczył linię limitu. Natychmiast odłożyć telefon i odzyskać teren.'],
      MID: ['ŻOŁNIERZU! Limit padł. Wróg przejął teren. Kontrofensywa, kurwa, teraz.'],
      HIGH: ['ŻOŁNIERZU! Wróg wziął Cię do niewoli bez jednego strzału. Odbić teren, kurwa, natychmiast.'],
    },
    STREAK: {
      LOW: ['ŻOŁNIERZU! Linia serii jest zagrożona. Utrzymać pozycję.'],
      MID: ['ŻOŁNIERZU! Seria pod ostrzałem. Kto opuści posterunek, ten sprząta latryny, kurwa.'],
      HIGH: ['ŻOŁNIERZU! Seria krwawi na polu bitwy. Ratować ją, kurwa, albo meldować o porażce.'],
    },
    DONE: {
      LOW: ['Misja wykonana. Nie myśl, że dostaniesz medal. Następna operacja.'],
      MID: ['Misja wykonana. Kurde, jestem zaskoczony. Nie przyzwyczajaj się. Spocznij. Na sekundę.'],
      HIGH: ['Misja wykonana, kurwa. Odnotowuję w raporcie jako anomalię. Następna operacja.'],
    },
    COMMENT: {
      LOW: ['Brak danych wywiadowczych na dziś. Rozkaz bez zmian: wykonać misję.'],
      MID: ['Wywiad nie dostarczył danych. Rozkaz bez zmian: do roboty, kurwa.'],
      HIGH: ['Brak danych z frontu. Nie zgaduję. Rozkazuję: wykonać misję, kurwa, i zameldować.'],
    },
    TAUNT: {
      LOW: ['ŻOŁNIERZU! Halo, żyjesz? Misja czeka.'],
      MID: ['ŻOŁNIERZU! Cel sam się nie zdobędzie, kurde.'],
      HIGH: ['ŻOŁNIERZU! Twoje misje czekają na wsparcie, a Ty gdzieś zdezerterowałeś, kurwa.'],
    },
    SAMPLE: {
      LOW: ['Wyobraź sobie: ŻOŁNIERZU! Wróg przejął popołudnie. Wróg nazywa się telefon. Natychmiast rozpocząć kontrofensywę.'],
      MID: ['Załóżmy, że wróg zajął Twój wieczór. ŻOŁNIERZU! Kurwa, oddałeś teren bez jednego wystrzału. Kontrofensywa!'],
      HIGH: ['Wyobraź sobie: ŻOŁNIERZU! Wróg przejął cały dzień, a Ty mu jeszcze kliknąłeś serduszko. Zdrada, kurwa. Do szeregu!'],
    },
  },
};

export function fallbackGroup(kind: AiMessageKind, trigger: NotificationTrigger | null): FallbackGroup {
  if (kind === 'TAUNT') return 'TAUNT';
  if (kind === 'ONBOARDING_SAMPLE') return 'SAMPLE';
  if (kind === 'DASHBOARD_COMMENT' || kind === 'SCREEN_TIME_COMMENT') return 'COMMENT';
  switch (trigger) {
    case 'LIMIT_EXCEEDED':
      return 'LIMIT';
    case 'STREAK_AT_RISK':
    case 'STREAK_LOST':
      return 'STREAK';
    case 'TASK_DONE':
    case 'DAY_PLAN_DONE':
    case 'LEVEL_UP':
      return 'DONE';
    default:
      return 'REMINDER';
  }
}

export function pickFallback(
  personality: Personality,
  level: RoastLevel,
  kind: AiMessageKind,
  trigger: NotificationTrigger | null,
  rng: () => number = Math.random,
): string {
  const list = FALLBACKS[personality][fallbackGroup(kind, trigger)][levelBand(level)];
  return list[Math.floor(rng() * list.length) % list.length];
}
