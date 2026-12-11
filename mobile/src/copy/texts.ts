import type { Personality } from '../shared';

/**
 * Local text base (spec §11, §20). TODO(spec §20): final message base / style undecided – provisional texts.
 * Bands: L1 = level 1 (NO vulgarity at all), L23 = levels 2–3 (mild swearing only, since level 2
 * allows only occasional mild words), L45 = levels 4–5.
 * Roasts target behaviour/habits only – never appearance, health, disability or other sensitive traits.
 * Sequence keys (e.g. acBrokenSequence) are ORDERED lists, not random pools.
 */
export type Band = 'L1' | 'L23' | 'L45';
export type BandLines = { L1: string[]; L23?: string[]; L45?: string[] };
export type CopyEntry = Record<Personality, BandLines>;

export const COPY = {
  loading: {
    GRANDMA: {
      L1: ['Chwileczkę, kochanie. Babcia szuka okularów i Twoich postępów.', 'Sprawdzam, czy przypadkiem nie zrobiłeś czegoś produktywnego.'],
      L23: ['Ładuję… Szybciej, niż Ty zabierasz się do roboty, to pewne.', 'Sprawdzam, czy przypadkiem nie zrobiłeś czegoś produktywnego. Nie robię sobie nadziei.'],
      L45: ['Ładuję. Babcia w tym czasie upiekłaby sernik, a Ty zrobiłbyś nic.', 'Sprawdzam Twoje postępy. Do jasnej cholery, gdzie one są?'],
    },
    TRAINER: {
      L1: ['Rozgrzewka danych. Ty też mógłbyś się rozgrzać.', 'Sprawdzam, czy przypadkiem nie zrobiłeś czegoś produktywnego.'],
      L23: ['Ładuję. Dawaj, szybciej niż Twoje postępy.', 'Serwer robi pompki. Ty dalej leżysz, co?'],
      L45: ['Ładuję, kurwa. Serwer przynajmniej się poci.', 'Sprawdzam postępy. Weź lupę, bo gołym okiem ich nie widać.'],
    },
    GENERAL: {
      L1: ['Zbieram meldunki z frontu. Spocznij na chwilę.', 'Rozpoznanie w toku. Sprawdzam, czy przypadkiem nie zrobiłeś czegoś produktywnego.'],
      L23: ['Wywiad ładuje dane. Nie ruszać się, żołnierzu.', 'Zbieram meldunki. Podejrzewam, że będą krótkie.'],
      L45: ['Ładowanie amunicji, kurwa mać. Stać w szeregu!', 'Wywiad przeczesuje teren w poszukiwaniu Twoich postępów. Zero śladów życia.'],
    },
  },
  emptyGoals: {
    GRANDMA: {
      L1: ['Brak celów. Ambitnie.', 'Pusto tu, kochanie. Jak w lodówce studenta.'],
      L23: ['Brak celów. No cóż, nie każdy musi mieć ambicje. Babcia rozumie. Chyba.'],
      L45: ['Zero celów. Babcia już nawet nie jest zawiedziona. Jest zrezygnowana, do cholery.'],
    },
    TRAINER: {
      L1: ['Brak celów. Ambitnie.', 'Pusta lista. Jak siłownia bez sprzętu.'],
      L23: ['Brak celów. Trening bez planu to zwykłe leżenie na macie.'],
      L45: ['Zero celów. Nawet Twoja kanapa ma ambitniejszy plan, do kurwy nędzy.'],
    },
    GENERAL: {
      L1: ['Brak celów. Ambitnie.', 'Brak przydzielonych operacji. Armia czeka na rozkazy.'],
      L23: ['Żadnych operacji. Wróg się cieszy, a sztab ziewa.'],
      L45: ['ZERO OPERACJI, żołnierzu! Wróg świętuje, a Ty, kurwa, stoisz z założonymi rękami.'],
    },
  },
  emptyGeneric: {
    GRANDMA: { L1: ['Nic tu nie ma, kochanie.'], L23: ['Pusto. Jak w Twoim kalendarzu produktywności.'], L45: ['Pusto jak w Twoim zeszycie z planami, do licha.'] },
    TRAINER: { L1: ['Nic tu jeszcze nie ma.'], L23: ['Pusto. Tak jak na Twoim liczniku powtórzeń.'], L45: ['Pusto, kurwa. Zero powtórzeń, zero serii.'] },
    GENERAL: { L1: ['Brak danych w tym sektorze.'], L23: ['Sektor pusty. Nawet wróg tu nie zagląda.'], L45: ['Sektor pusty jak lista Twoich zwycięstw, do cholery.'] },
  },
  networkError: {
    GRANDMA: {
      L1: ['Nawet internet ma dziś mniej motywacji niż Ty.', 'Internet poszedł na drzemkę. Babcia też by chciała.'],
      L23: ['Nawet internet ma dziś mniej motywacji niż Ty. A to wyczyn.'],
      L45: ['Internet się poddał. Pewnie zobaczył Twoje plany na dziś, cholera jasna.'],
    },
    TRAINER: {
      L1: ['Nawet internet ma dziś mniej motywacji niż Ty.'],
      L23: ['Internet zszedł z bieżni. Słabeusz, jak ktoś, kogo znamy.'],
      L45: ['Internet wyzionął ducha, kurwa. Nawet on nie wytrzymał Twojego tempa.'],
    },
    GENERAL: {
      L1: ['Łączność z dowództwem zerwana.', 'Nawet internet ma dziś mniej motywacji niż Ty.'],
      L23: ['Łączność przerwana! Sabotaż albo zwykła awaria. Raczej awaria.'],
      L45: ['Łączność padła, kurwa mać! Radiooperator zdezerterował.'],
    },
  },
  genericError: {
    GRANDMA: { L1: ['Coś poszło nie tak. Nie, tym razem to nie Twoja wina.'], L23: ['Coś się popsuło. Wyjątkowo nie przez Ciebie, kochanie.'], L45: ['Coś się, do cholery, zepsuło. Nawet aplikacja ma dziś gorszy dzień.'] },
    TRAINER: { L1: ['Coś poszło nie tak. Spróbuj jeszcze raz.'], L23: ['Błąd. Zdarza się najlepszym. Tobie częściej.'], L45: ['Coś się wyjebało. Tym razem nie Ty. Szok.'] },
    GENERAL: { L1: ['Operacja nie powiodła się. Spróbuj ponownie.'], L23: ['Awaria sprzętu! Powtórzyć operację.'], L45: ['Sprzęt się zesrał, żołnierzu! Powtórzyć operację!'] },
  },
  taskCompleted: {
    GRANDMA: {
      L1: ['Zaliczone. Jestem równie zaskoczona jak Ty.', 'No proszę. Babcia aż usiadła z wrażenia.'],
      L23: ['Zaliczone. Zadzwonię do cioci, bo sama sobie nie wierzę.'],
      L45: ['Zaliczone. Do jasnej cholery, jednak potrafisz. Nie przyzwyczajaj się.'],
    },
    TRAINER: {
      L1: ['Zaliczone. Jestem równie zaskoczony jak Ty.', 'Jedno powtórzenie zrobione. Jeszcze tylko całe życie.'],
      L23: ['Zaliczone. O kurde. Jednak umiesz.'],
      L45: ['O kurwa. Jednak umiesz. Nie przyzwyczajaj się do tego komentarza.'],
    },
    GENERAL: {
      L1: ['Misja zaliczona. Sztab odnotował.', 'Zaliczone. Jestem równie zaskoczony jak Ty.'],
      L23: ['Cel zdobyty. Sztab w szoku. Kontynuować natarcie.'],
      L45: ['Cel zdobyty, kurwa! Sztab otwiera szampana, którego nie planował otwierać.'],
    },
  },
  levelUp: {
    GRANDMA: {
      L1: ['Nowy poziom. Babcia zawsze wiedziała, że coś z Ciebie będzie. Kiedyś.'],
      L23: ['Awans. Powiem sąsiadkom. Nie uwierzą, ale powiem.'],
      L45: ['Nowy poziom! Cholera, chyba muszę zmienić o Tobie zdanie. Chyba.'],
    },
    TRAINER: {
      L1: ['Nieźle. To dopiero rozgrzewka.'],
      L23: ['Level up. Teraz zaczyna się prawdziwy trening, mięczaku.'],
      L45: ['Level up, kurwa. Nie świętuj, tylko wracaj do serii.'],
    },
    GENERAL: {
      L1: ['Awans! Nieźle. To dopiero rozgrzewka.'],
      L23: ['Awans polowy. Nie spoczywać na laurach, żołnierzu!'],
      L45: ['AWANS, kurwa! Medal dostaniesz po wojnie. Wróg nie śpi.'],
    },
  },
  offlineQueued: {
    GRANDMA: { L1: ['Brak internetu. Zapisałam to sobie i wyślę, jak wróci.'], L23: ['Zapisane w zeszyciku. Internet ma wolne, ja nie.'], L45: ['Internet znowu nawalił, do cholery. Zapisałam w zeszyciku, wyślę później.'] },
    TRAINER: { L1: ['Offline. Zapisałem, wyślę, jak wróci sieć.'], L23: ['Brak sieci. Zapisane, nie wymigasz się.'], L45: ['Sieć padła, kurwa. Zapisane, wyślę, jak wstanie.'] },
    GENERAL: { L1: ['Brak łączności. Meldunek zapisany, zostanie wysłany później.'], L23: ['Łączność przerwana. Meldunek czeka w okopie.'], L45: ['Łączność w dupie. Meldunek zabezpieczony, wyślemy przy pierwszej okazji.'] },
  },
  restDay: {
    GRANDMA: { L1: ['Dzień odpoczynku. Odpocznij, kochanie.'], L23: ['Dzień wolny. Babcia też dziś nic nie robi, ale babcia ma swoje lata.'], L45: ['Dzień odpoczynku. Dziś bez gadania. Jutro, do cholery, nadrobimy.'] },
    TRAINER: { L1: ['Dzień regeneracji. Mięśnie też muszą odpocząć.'], L23: ['Regeneracja. Odpoczywaj, ale z godnością.'], L45: ['Dzień regeneracji. Dziś odpuszczam, jutro wracamy do zapierdolu.'] },
    GENERAL: { L1: ['Przepustka. Dzień odpoczynku zatwierdzony przez sztab.'], L23: ['Przepustka! Odpocząć, ale nie zdezerterować.'], L45: ['Przepustka, żołnierzu. Jutro pobudka o świcie, kurwa mać.'] },
  },
  dashboardNoComment: {
    GRANDMA: { L1: ['Babcia jeszcze nic nie powiedziała. Ale patrzy.'], L23: ['Babcia milczy. To nie jest dobry znak.'], L45: ['Babcia milczy. U niej to gorsze niż krzyk.'] },
    TRAINER: { L1: ['Brak komentarza. Trener obserwuje.'], L23: ['Trener jeszcze milczy. Nie ciesz się.'], L45: ['Trener milczy, bo szuka słów. Niecenzuralnych.'] },
    GENERAL: { L1: ['Brak nowych rozkazów. Czekać.'], L23: ['Dowództwo milczy. Cisza przed burzą.'], L45: ['Sztab milczy. Następny meldunek będzie, kurwa, głośny.'] },
  },
  /** No screen-time data (no access / no sync yet). Never invent numbers – joke about the missing data instead. */
  noScreenTimeData: {
    GRANDMA: {
      L1: ['Brak danych, kochanie. Czy może brak chęci do roboty?', 'Babcia nie widzi Twoich statystyk. Może to i lepiej.'],
      L23: ['Brak danych. Czy może brak chęci do roboty? Babcia ma swoje podejrzenia.'],
      L45: ['Brak danych. Albo telefon milczy, albo Ty się ukrywasz, do cholery.'],
    },
    TRAINER: {
      L1: ['Brak danych. Czy może brak chęci do roboty?', 'Licznik stoi. Ty pewnie też.'],
      L23: ['Brak danych. Czy może brak chęci do roboty? Trener obstawia to drugie.'],
      L45: ['Zero danych. Albo brak dostępu, albo brak jaj do pokazania wyników, kurwa.'],
    },
    GENERAL: {
      L1: ['Brak meldunku. Czy może brak chęci do roboty?', 'Wywiad nic nie wie. Na razie.'],
      L23: ['Brak meldunku z frontu. Wywiad podejrzewa dezercję.'],
      L45: ['Zero meldunków, żołnierzu. Albo radio padło, albo zdezerterowałeś, kurwa mać.'],
    },
  },

  // ───────── Fake anti-cheat (spec §11)
  acTitle: {
    GRANDMA: { L1: ['Chwileczkę, kochanie…'] },
    TRAINER: { L1: ['Stop. Kontrola.'], L45: ['Stop, kurwa. Kontrola.'] },
    GENERAL: { L1: ['KONTROLA WOJSKOWA'] },
  },
  acRunawayDodge: {
    GRANDMA: { L1: ['Oj, a dokąd to tak szybko?', 'Babcia nie nadąża, ale przycisk tak.'], L23: ['Złap mnie, skoro jesteś taki produktywny.', 'Za wolno, kochanie.'], L45: ['Gonisz przycisk szybciej niż swoje cele. Do cholery, co za ironia.'] },
    TRAINER: { L1: ['Za wolno! Jeszcze raz.', 'Sprint za przyciskiem. Cardio się liczy.'], L23: ['Ruszaj się! To Twój trening na dziś.', 'Za wolno, mięczaku.'], L45: ['Szybciej, kurwa! Przycisk ma lepszą kondycję niż Ty.', 'Biegnij, ślimaku!'] },
    GENERAL: { L1: ['Cel manewruje! Namierzaj dalej.', 'Unik! Spróbuj ponownie.'], L23: ['Wróg zmienia pozycję! Namierzaj, żołnierzu!'], L45: ['Cel ucieka, kurwa mać! Ognia, ognia!'] },
  },
  acRunawayFinal: {
    GRANDMA: { L1: ['No dobrze, już nie uciekam. Klikaj.'], L23: ['Babcia się zmęczyła. Klikaj, kochanie.'], L45: ['Dobra, cholera, zmęczyłam się. Klikaj.'] },
    TRAINER: { L1: ['Dobra, stoję. Klikaj.'], L23: ['Przycisk dostał zadyszki. Klikaj.'], L45: ['Dobra, kurwa, stoję. Klikaj, zanim się rozmyślę.'] },
    GENERAL: { L1: ['Cel unieruchomiony. Zatwierdzić!'], L23: ['Cel unieruchomiony. Ognia!'], L45: ['Cel przygwożdżony, kurwa! Zatwierdzaj!'] },
  },
  /** ORDERED: shown after 1st, 2nd, 3rd tap on the "broken" button. */
  acBrokenSequence: {
    GRANDMA: {
      L1: ['Naprawdę, kochanie?', 'Babcia wie, kiedy ktoś coś ukrywa…', 'I mam Ci tak po prostu uwierzyć?'],
      L23: ['Serio?', 'Nie oszukuj babci, wiem, że tego nie zrobiłeś.', 'I mam Ci tak po prostu uwierzyć?'],
      L45: ['Serio?', 'Nie oszukuj, wiem, że tego nie zrobiłeś. Babcia widzi wszystko.', 'I mam Ci tak po prostu uwierzyć, do cholery?'],
    },
    TRAINER: {
      L1: ['Serio?', 'Nie oszukuj, wiem, że tego nie zrobiłeś.', 'I mam Ci tak po prostu uwierzyć?'],
      L45: ['Serio, kurwa?', 'Nie oszukuj, wiem, że tego nie zrobiłeś.', 'I mam Ci tak po prostu uwierzyć?'],
    },
    GENERAL: {
      L1: ['Meldunek odrzucony.', 'Żołnierzu, nie oszukuj. Wywiad wie swoje.', 'I sztab ma Ci tak po prostu uwierzyć?'],
      L23: ['Serio, żołnierzu?', 'Nie oszukuj, wywiad twierdzi, że tego nie zrobiłeś.', 'I mam Ci tak po prostu uwierzyć?'],
      L45: ['SERIO?!', 'Nie oszukuj, kurwa. Wywiad wie, że tego nie zrobiłeś.', 'I mam Ci tak po prostu uwierzyć?'],
    },
  },
  acBrokenFinal: {
    GRANDMA: { L1: ['No dobrze. Zaliczam. Ale babcia patrzy.'], L23: ['Dobra, kochanie. Zaliczam. Niech Ci będzie.'], L45: ['Dobra, do cholery. Zaliczam.'] },
    TRAINER: { L1: ['No dobra. Zaliczam.'], L23: ['Dobra, kurde. Zaliczam.'], L45: ['Dobra, kurwa. Zaliczam.'] },
    GENERAL: { L1: ['Meldunek przyjęty. Zaliczam.'], L23: ['Dobra, do diabła. Zaliczam.'], L45: ['Dobra, kurwa. Zaliczam. Odmaszerować.'] },
  },
  acInterrogationQuestions: {
    GRANDMA: {
      L1: ['A o której to zrobiłeś, kochanie?', 'A ktoś to widział?', 'Na pewno nie oglądałeś przy tym filmików?'],
      L23: ['A świadkowie są?', 'Ile razy przy tym sprawdziłeś telefon?', 'Przysięgasz na mój sernik?'],
      L45: ['Patrz babci w oczy. Naprawdę to zrobiłeś?', 'Ile razy w trakcie odpaliłeś te cholerne filmiki?', 'Przysięgasz na wszystkie moje serniki?'],
    },
    TRAINER: {
      L1: ['Ile to trwało?', 'Było ciężko?', 'Zrobiłbyś to jeszcze raz?'],
      L23: ['Ile serii? Tylko nie kłam.', 'Spociłeś się choć trochę?', 'Kto był świadkiem?'],
      L45: ['Ile to, kurwa, trwało naprawdę?', 'Telefon był w drugim pokoju? Tylko szczerze.', 'Dałbyś sobie za to rękę uciąć? Nie dawaj, przyda się do pompek.'],
    },
    GENERAL: {
      L1: ['Godzina wykonania misji?', 'Czy misję wykonano zgodnie z rozkazem?', 'Czy są świadkowie?'],
      L23: ['Podaj godzinę rozpoczęcia operacji!', 'Czy wróg (telefon) był w zasięgu?', 'Kto potwierdzi meldunek?'],
      L45: ['GODZINA ROZPOCZĘCIA OPERACJI?!', 'Czy wróg, kurwa, przejął w trakcie kontrolę?', 'Kto potwierdzi meldunek? Imię i stopień!'],
    },
  },
  acInterrogationVerdict: {
    GRANDMA: { L1: ['No dobrze. Brzmi wiarygodnie. Prawie.'], L23: ['Odpowiedzi podejrzane, ale babcia jest dziś dobra.'], L45: ['Kręcisz jak zawsze, ale niech Ci będzie, do cholery.'] },
    TRAINER: { L1: ['Przesłuchanie zaliczone. Wierzę Ci. Na razie.'], L23: ['Odpowiedzi słabe jak rozgrzewka, ale zaliczam.'], L45: ['Ściemniasz, kurwa, ale ładnie. Zaliczam.'] },
    GENERAL: { L1: ['Przesłuchanie zakończone. Meldunek uznany.'], L23: ['Zeznania niespójne, ale sąd polowy uniewinnia.'], L45: ['Zeznania, kurwa, do niczego. Sąd polowy i tak uniewinnia.'] },
  },
  acCredibilityProgress: {
    GRANDMA: { L1: ['Zakładam okulary…', 'Sprawdzam w zeszyciku…', 'Liczę na palcach…'], L45: ['Zakładam okulary…', 'Przeglądam Twoje stare obietnice, Boże drogi…', 'Porównuję z historią wymówek…'] },
    TRAINER: { L1: ['Analizuję wiarygodność…', 'Mierzę tętno wymówek…', 'Liczę powtórzenia…'], L23: ['Skanuję poziom ściemy…', 'Mierzę tętno wymówek…', 'Liczę powtórzenia…'], L45: ['Skanuję poziom pierdolenia…', 'Mierzę tętno wymówek…', 'Liczę powtórzenia…'] },
    GENERAL: { L1: ['Wywiad analizuje meldunek…', 'Sprawdzam zdjęcia satelitarne…', 'Przesłuchuję świadków…'], L45: ['Wywiad, kurwa, analizuje…', 'Sprawdzam zdjęcia satelitarne…', 'Przesłuchuję świadków…'] },
  },
  acCredibilityResult: {
    GRANDMA: { L1: ['Wynik: podejrzanie dobrze. Dobra, tym razem Ci uwierzę.'], L23: ['Wykryto podejrzanie wysoki poziom produktywności. Dobra, tym razem Ci uwierzę.'], L45: ['Wykryto podejrzanie wysoki poziom produktywności. Cholera, tym razem Ci uwierzę.'] },
    TRAINER: { L1: ['Wykryto podejrzanie wysoki poziom produktywności. Dobra, tym razem Ci uwierzę.'], L45: ['Wykryto podejrzanie wysoki poziom produktywności. Kurwa, tym razem Ci uwierzę.'] },
    GENERAL: { L1: ['Analiza zakończona. Wykryto podejrzanie wysoki poziom produktywności. Meldunek przyjęty.'], L23: ['Wykryto podejrzanie wysoki poziom produktywności. Dobra, tym razem Ci uwierzę, żołnierzu.'], L45: ['Wykryto podejrzanie wysoki poziom produktywności. Kurwa mać, tym razem uwierzę.'] },
  },
  /** stats confrontation – filled ONLY with real numbers; never framed as proof of cheating */
  acStatsScreen: {
    GRANDMA: { L1: ['Dziś {minutes} min w telefonie, kochanie. Tak tylko mówię.'], L23: ['{minutes} minut w telefonie dzisiaj. Babcia tylko liczy, nie ocenia. No dobrze, ocenia.'], L45: ['{minutes} minut w tym cholernym telefonie. Babcia liczyła dwa razy.'] },
    TRAINER: { L1: ['Dziś {minutes} min ekranu. Ciekawy trening kciuka.'], L23: ['{minutes} minut ekranu. Twój kciuk zrobił dziś porządny trening.'], L45: ['{minutes} minut ekranu, kurwa. Kciuk na olimpiadę, reszta na ławkę.'] },
    GENERAL: { L1: ['Raport: {minutes} min pod okupacją ekranu.'], L23: ['Wróg przejął dziś {minutes} minut Twojego dnia.'], L45: ['Wróg przejął {minutes} minut, kurwa mać. To się nazywa okupacja.'] },
  },
  acStatsPlan: {
    GRANDMA: { L1: ['Plan na dziś zrobiony w {percent}%.'], L23: ['Plan dnia: {percent}%. Babcia pamięta czasy, kiedy plany się robiło.'], L45: ['Plan dnia: {percent}%. Do jasnej cholery, i tak więcej, niż się spodziewałam.'] },
    TRAINER: { L1: ['Plan dnia: {percent}%.'], L23: ['Plan dnia: {percent}%. Seria niedokończona, ale lecimy.'], L45: ['Plan dnia: {percent}%. Reszta planu też sama się, kurwa, nie zrobi.'] },
    GENERAL: { L1: ['Realizacja rozkazów: {percent}%.'], L23: ['Realizacja rozkazów: {percent}%. Sztab notuje.'], L45: ['Realizacja rozkazów: {percent}%. Gdzie reszta oddziału, kurwa?'] },
  },
  acStatsLimits: {
    GRANDMA: { L1: ['Przekroczone dziś limity: {count}.'], L23: ['Przekroczone limity: {count}. Babcia nic nie mówi. Babcia tylko wzdycha.'], L45: ['Przekroczone limity: {count}. Cholera jasna, kochanie.'] },
    TRAINER: { L1: ['Przekroczone limity: {count}.'], L23: ['Przekroczone limity: {count}. Dyscyplina na urlopie.'], L45: ['Przekroczone limity: {count}. Dyscyplina leży i kwiczy, kurwa.'] },
    GENERAL: { L1: ['Przełamane linie obrony: {count}.'], L23: ['Przełamane linie obrony: {count}. Wróg nie śpi.'], L45: ['Przełamane linie obrony: {count}. Kurwa mać, gdzie była warta?'] },
  },
  acStatsStreak: {
    GRANDMA: { L1: ['Twoja seria: {streak} dni. Nie zepsuj jej, kochanie.'], L23: ['Seria: {streak} dni. Szkoda by było ją zepsuć, prawda?'], L45: ['Seria: {streak} dni. Zepsujesz ją, to babcia się, cholera, obrazi.'] },
    TRAINER: { L1: ['Seria: {streak} dni. Nie odpuszczaj.'], L23: ['Seria: {streak} dni. Nie spieprz tego.'], L45: ['Seria: {streak} dni. Spierdolisz to, to zaczynamy od zera.'] },
    GENERAL: { L1: ['Dni bez porażki: {streak}.'], L23: ['Dni bez porażki: {streak}. Utrzymać pozycję!'], L45: ['Dni bez porażki: {streak}. Oddasz pozycję, to Cię, kurwa, zdegraduję.'] },
  },
  acStatsOutro: {
    GRANDMA: { L1: ['To tylko liczby, nie oskarżenie. Zaliczam.'], L23: ['To nie dowód, tylko fakty. Babcia zalicza.'], L45: ['To nie dowód, tylko fakty, do cholery. Zaliczam.'] },
    TRAINER: { L1: ['Tylko liczby, żadnych oskarżeń. Zaliczam.'], L23: ['To nie dowód. Ale liczby mówią swoje. Zaliczam.'], L45: ['To nie dowód, kurwa, tylko statystyki. Zaliczam.'] },
    GENERAL: { L1: ['Dane nie są dowodem. Meldunek przyjęty.'], L23: ['To nie dowód, to raport wywiadu. Zaliczam.'], L45: ['To nie dowód, kurwa, to wywiad. Zaliczam.'] },
  },
} satisfies Record<string, CopyEntry>;

export type CopyKey = keyof typeof COPY;

/** Personality-independent UI labels. */
export const UI = {
  retry: 'Ponów',
  skip: 'Pomiń',
  cancel: 'Anuluj',
  done: 'Zaliczone',
  confirmFinal: 'Zaliczam',
  report: 'Zgłoś',
  save: 'Zapisz',
  next: 'Dalej',
  back: 'Wstecz',
  interrogationAnswers: ['Tak', 'Nie', 'Bez komentarza', 'Przysięgam'],
  credibilityDisclaimer: 'Spokojnie, to żart. Niczego naprawdę nie analizujemy.',
  statsDisclaimer: 'To Twoje prawdziwe dzisiejsze dane – nie dowód oszustwa.',
};
