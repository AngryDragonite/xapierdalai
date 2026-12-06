# XapierdalAI – specyfikacja funkcjonalna MVP 1.0 (kopia robocza, skrócona do wymagań)

Hasło: „Twoje wymówki. Nasz materiał komediowy.” Produktywność + cele + anty-prokrastynacja; bezczelny humor, sarkazm, wulgaryzmy (dobrowolne), roasty AI, rywalizacja ze znajomymi. Inspiracje: Duolingo (streaki), Strava (znajomi), Grok (humor), Spotify Wrapped (podsumowania), habit tracker, screen time tracker. Osobowość ma być wszędzie: powiadomienia, UI, animacje, osiągnięcia, rankingi, raporty.

## §2 Technologia
RN + TS (Android first, iOS później), NestJS + TS, PostgreSQL, FCM, natywny tracking Androida. AI tylko przez backend (klucze nie w aplikacji). Modele: Claude Haiku 5.5 (powiadomienia, krótkie), Grok 4.7 (raporty grupowe) – nazwy konfigurowalne bez przebudowy. TODO: potwierdzić dostępność/ID/ceny. Bez własnego modelu, bez systemu testowania wielu modeli.

## §3 Zasady
Przy TODO: nie podejmuj decyzji biznesowej; przygotuj strukturę; jawnie oznaczona tymczasowa konfigurowalna wartość; komentarz TODO; nierozstrzygnięte decyzje do TODO.md; nie przedstawiaj tymczasowych rozwiązań jako ukończonych. Nie rozszerzaj zakresu.

## §4 Onboarding
1 humorystyczne intro, 2 rejestracja/logowanie, 3 nazwa+awatar, 4 osobowość AI, 5 poziom roastu, 6 przykładowy roast dla konfiguracji, 7 godziny powiadomień, 8 opcjonalny dostęp do statystyk, 9 wybór monitorowanych aplikacji, 10 pierwszy cel, 11 dashboard. Krótki, zabawny. Dostęp do statystyk nieobowiązkowy. Wszystkie preferencje zmienialne później. TODO: metody logowania, wygląd, domyślna osobowość, domyślny poziom, minimalny wiek/dostęp do mocnych roastów.

## §5 Ekrany
5.1 Dashboard: postać AI, ostatni komentarz/roast, poziom, pasek XP, streak, % dzisiejszego planu, dzisiejsze cele i checkpointy, nadchodzące terminy, dzisiejszy screen time, przekroczone limity, skrót „dodaj cel”, info o nowym raporcie. Reaguje dynamicznie (nic nie zrobione → niezadowolona postać; limit IG → komentarz; wszystko zrobione → sarkastyczne uznanie, nie szczera pochwała).
5.2 Cele: listy aktywne/ukończone/zawieszone; tworzenie, edycja, archiwizacja, usuwanie, postępy, checkpointy, oznaczanie wykonania, historia, dni odpoczynku.
5.3 Screen Time: łączny czas, podział na aplikacje, liczba uruchomień (jeśli wiarygodna), limity i wykorzystanie, dzień/tydzień/miesiąc, porównanie z poprzednim okresem, komentarz AI, informacja o kompletności danych.
5.4 Społeczność: znajomi, grupy (tworzenie/dołączanie), aktywność znajomych, rankingi, udostępnione postępy, zaczepki, raporty grupowe.
5.5 Raporty: aktualny i poprzednie raporty tygodniowe, reakcje, tytuły tygodniowe, eksport raportu/fragmentu jako grafiki.
5.6 Profil/ustawienia: nazwa, awatar, poziom, XP, ranga, osiągnięcia, rekordy streaków, historia aktywności, osobowość, poziom roastu, powiadomienia, tracking, prywatność, udział w roastach grupowych, konto i usuwanie danych.
TODO: dolna nawigacja, identyfikacja wizualna.

## §6 Cele
Typy: jednorazowe (opcjonalnie z checkpointami), cykliczne (rozliczane w okresie, potem nowy cykl, historia cykli zachowana; np. 3×/tydz.), ilościowe (ręczny postęp, np. 300 stron), czasowe (np. 60 min dziennie), ograniczające aplikacje (np. max 30 min IG/dzień – automatycznie gdy kompletne dane). Checkpointy – mniejsze etapy, postęp celu aktualizowany. Pola: nazwa, opis, typ, wartość docelowa+jednostka, termin/częstotliwość, checkpointy, widoczność, status. Cele prywatne wpływają na statystyki, szczegóły nie są ujawniane. TODO: typy/jednostki, max aktywnych celów, ważenie checkpointów, trudność, nadrabianie, zawieszanie/przekładanie.

## §7 Osobowości (3), niezależne od intensywności
Każda: wygląd, słownictwo, sposób budowania żartów, styl powiadomień, reakcje na wykonane/niewykonane, komunikaty utrudnień (fake anti-cheat), własna legendarna pochwała.
GRANDMA – zawiedziona babcia: pasywna agresja, ironia, udawane rozczarowanie, kontrast planów z zachowaniem; rzadziej krzyczy i przeklina. Np. „Nie przejmuj się mną, kochanie. Oglądaj dalej te filmiki. Nauka najwyraźniej poczeka do emerytury.” Bez prawdziwych traum, problemów rodzinnych, szantażu emocjonalnego.
TRAINER – wkurwiony trener personalny: bezpośredni, mocny sarkazm, wulgaryzmy, wyśmiewa wymówki, absurdalne porównania, krótkie polecenia; cele = trening. Np. „Twój kciuk zrobił dziś porządny trening. Szkoda, że mózg miał dzień regeneracji.”
GENERAL – bezwzględny generał: wojskowa dyscyplina, rozkazy, absurd, mocne wulgaryzmy; cele = operacje, niewykonane = nieudane misje, rozpraszacze = wróg. Np. „ŻOŁNIERZU! Wróg przejął trzy godziny twojego dnia. Wróg nazywa się Instagram. Natychmiast rozpocząć kontrofensywę.”
Różnią się narracją, nie tylko liczbą przekleństw. TODO: nazwy, wygląd, animacje, powiedzonka, grafiki.

## §8 Poziomy roastu (5) × 3 postacie = 15 kombinacji
1 Delikatna uszczypliwość – bez wulgaryzmów, lekka ironia. 2 Pasywna agresja – wyraźny sarkazm, sporadyczne łagodne przekleństwa. 3 Opierdol – polecenia, naturalne wulgaryzmy, odniesienia do statystyk. 4 Bez litości – mocniejsze wulgaryzmy, kreatywne roasty, absurdalne metafory, nawiązania do wpadek. 5 Totalna anihilacja – najbardziej kreatywny, spersonalizowany, powracające żarty (nie tylko więcej przekleństw).
Roast dotyczy zachowania/nawyków/prokrastynacji; NIGDY wartości człowieka, wyglądu, zdrowia, niepełnosprawności, cech wrażliwych. Zmiana poziomu/osobowości w dowolnym momencie. TODO: nazwy poziomów, domyślny poziom, tryby stały/dynamiczny/losowy/chaos, eskalacja. W żadnym trybie intensywność nie przekracza zaakceptowanego poziomu.

## §9 Powiadomienia AI
Domyślnie 5/dzień, generowane indywidualnie przez AI. Kontekst: aktywne cele, postęp, niewykonane checkpointy, terminy, screen time, przekroczone limity, historia, streaki, poziom, ostatnie powiadomienia, osobowość, poziom roastu. Backend przygotowuje OGRANICZONY kontekst. Wyzwalacze: losowe przypomnienie, brak postępów, zbliżający się termin, przekroczony limit, pogorszenie statystyk, ryzyko utraty streaka, wykonanie zadania/planu dnia, inne. Nie zawsze o tych samych godzinach – rozłożone w dozwolonym oknie. 5 = budżet; zdarzenia (np. limit) zużywają budżet. Godziny ciszy, ograniczenie, wyłączenie. W dni odpoczynku bez roastów za zawieszone cele. AI nie może wymyślać statystyk/zdarzeń/niepowodzeń. Fallback lokalny przy braku danych/błędzie API – nie może udawać analizy. TODO: algorytm planowania, priorytety, max liczba, synchronizacja, kontekst poprzednich roastów, limit powiadomień społecznościowych, wiadomości po interakcji.

## §10 Screen Time (Android)
Monitorowanie wybranych aplikacji (IG, FB, TikTok, YT, Reddit, Snapchat, X, inne). Użytkownik sam przyznaje uprawnienia i wybiera aplikacje. Zbierane: czas per aplikacja, liczba sesji/uruchomień, dzienne/tygodniowe sumy, godziny korzystania, długie sesje, kompletność. Użycie: statystyki, auto-aktualizacja celów limitujących, powiadomienia, raporty, rankingi, porównanie produktywności. Nie zakładaj, że YouTube = prokrastynacja (konfiguracja użytkownika). Nie czytać treści/wiadomości. Tło nie w czasie rzeczywistym, ograniczenia Androida. TODO: interwały, domyślna lista, agregacja sesji, wiele urządzeń, przeglądarki.

## §11 Fake Anti-Cheat (komediowy)
Czasem utrudnia zaliczenie: uciekający przycisk „Zaliczone” (kilka ucieczek); niedziałający przycisk z sekwencją „Serio?” → „Nie oszukuj, wiem, że tego nie zrobiłeś.” → „I mam Ci tak po prostu uwierzyć?” → „Dobra, kurwa. Zaliczam.”; przesłuchanie (pytania); udawana analiza wiarygodności („Wykryto podejrzanie wysoki poziom produktywności. Dobra, tym razem Ci uwierzę.”); konfrontacja ze statystykami (rzeczywiste dane, nie jako dowód oszustwa). Zależne od osobowości. Losowo, krótko, zawsze pozwala zaliczyć, bez utraty postępu, bez XP za kliknięcia, bez bezterminowej blokady, do pominięcia/wyłączenia, uwzględnia dostępność i reduce motion. Gotowe teksty lokalne OK. TODO: prawdopodobieństwo (10–20%), max prób, max czas, specjalne zdarzenia, animacje.

## §12 XP, poziomy, rangi
XP, poziom, postęp do poziomu, rangi, historia osiągnięć, bonusy za regularność i cele długoterminowe, ograniczenia farmienia. Rangi przykładowe: 1 Profesjonalny odkładacz, 5 Minister Wymówek, 10 W końcu coś robisz, 20 Człowiek czynu, 30 Maszyna, 50 Nie do zatrzymania, 75 Legenda, 100 Zasłużony szacunek. Widoczne w profilu i grupach. Awans → sarkastyczna reakcja postaci (nie szczera pochwała). Nie dawać nieograniczonego XP za każdy checkpoint (rozdrabnianie). TODO: algorytm XP, dzienny limit, bonusy streak, progi, max poziom, nazwy rang, korekta po cofnięciu, XP vs punkty rankingowe.

## §13 Streaki
Per cel (zgodnie z częstotliwością: 3×/tydz. nie wymaga codziennej aktywności), globalny, najdłuższy, historia, ryzyko utraty, reakcja AI na utratę. Dni odpoczynku nie przerywają streaka. TODO: definicja globalnego, minimalny %, streaki tygodniowe, nadrabianie, zamrażanie, strefy czasowe/DST.

## §14 Legendarna pochwała
Normalnie AI nie chwali szczerze (tylko sarkastyczne uznanie, np. „O kurde. Jednak umiesz. Nie przyzwyczajaj się do tego komentarza.”). Po warunku – jedyna szczera pochwała: raz na konto, wyjątkowa animacja, unikatowa odznaka, widoczna w profilu, do udostępnienia, treść wg aktualnej postaci (Generał: „Żołnierzu. Misja zakończona sukcesem. Po raz pierwszy nie mam żadnych uwag. To był zaszczyt służyć razem z Tobą. Spocznij.”). Zmiana osobowości nie pozwala zdobyć ponownie. Treść nie może być wcześniej ujawniona. TODO: warunek, poziom, czas, zachowanie poziomów po, treści, animacja.

## §15 Znajomi i grupy
Grupy: zaproszenie linkiem/kodem, dołączanie/opuszczanie, członkowie, ich poziomy i rangi, udostępnione cele/postępy/screen time, rankingi, wspólne raporty tygodniowe, reakcje, zaczepki. Widoczność celu: Prywatny / tylko procent / nazwa+postęp. Screen time ma osobne ustawienia widoczności. Dane prywatne nie trafiają do raportów grupowych ani odpowiedzi AI dla innych. Tablica aktywności: zadanie ukończone, awans, rekord streaka, utrata streaka, cel długoterminowy ukończony, raport wygenerowany – z prywatnością. Zaczepki: „Halo, żyjesz?”, „Cel sam się nie zrobi.”, „Piękny progres. Prawie go widać.”, „Nie wierzę Ci.”, „Podejrzanie produktywny.” + generowane przez AI z udostępnionych danych. Można odmówić zaczepek, wyciszyć grupę, zablokować osobę. Bez otwartego czatu. TODO: max grup, max członków, admini, zasady znajomych, limity zaczepek, forma reakcji, wspólna postać grupy.

## §16 Rankingi grupowe
Rodzaje: % realizacji celów, XP, regularność/streaki, screen time, poprawa względem poprzedniego tygodnia. Okres: tydzień. Różne cele – więcej zadań ≠ większa produktywność. Niekompletne dane nigdy nie są najlepszym wynikiem (brak dostępu do screen time ≠ wygrana). Status niekompletnych danych widoczny bez prywatnych szczegółów. TODO: punktacja, minimalna kompletność, remisy, granice okresu, strefa czasowa, dołączenie w trakcie tygodnia, różne zestawy aplikacji, prywatne cele w wynikach.

## §17 Cotygodniowy AI Roast Report
Raz w tygodniu backend agreguje statystyki uczestników grupy i generuje JEDEN wspólny raport AI. Zawartość: intro, realizacja celów, screen time, porównanie członków, indywidualne roasty, sukcesy i porażki tygodnia, porównanie z poprzednimi tygodniami, tytuły tygodniowe, podsumowanie. Może nawiązywać do wcześniejszych raportów (powracające żarty). Zabawny, inteligentny, nieprzewidywalny. Powiadomienie: „Cotygodniowy raport kompromitacji jest już dostępny. 💀”. Musi: opierać się na prawdziwych danych, prywatność, zgoda na udział, max intensywność każdej osoby, brak danych ≠ oszustwo, nie wymyślać, zapis w historii, reakcje. Błąd AI → bezpieczna obsługa; retry nie może opublikować kilku raportów za ten sam okres. Udostępnienie własnego fragmentu jako grafiki bez danych innych. TODO: dzień/godzina (proponowana niedziela 20:00), format, długość, osobowość autora, intensywność raportu, raporty indywidualne bez grupy, pamięć żartów, szablony grafik.

## §18 Tytuły tygodniowe
Król Brainrotu (najwięcej social media), Prezes Scrollingu (wysoki screen time), Minister Wymówek (najwięcej przełożonych zadań), Pracownik miesiąca Meta (IG+FB), Duch tygodnia (najmniejsza aktywność), Nocny Scrollownik (noc), Upadek imperium (największy spadek), Redemption Arc (największa poprawa), Maszyna (najlepsza realizacja), Cyfrowy Mnich (najniższy screen time). Widoczne przy nazwie przez tydzień i w raportach. Odróżniać od stałych rang/osiągnięć. TODO: lista, warunki, wiele tytułów dla jednej osoby, historia, ukrywanie.

## §19 Rzeczywisty Anti-Cheat
19.1 Historia zmian celów i postępów; brak wielokrotnego XP za checkpoint; ograniczenie rozdrabniania; brak retroaktywnej poprawy rankingu przez zmniejszanie targetu; dane rankingowe przetrwają usunięcie/archiwizację; walidacja postępu; wersja planu obowiązująca w okresie.
19.2 XP liczy backend; klient nie przesyła XP; idempotencja; dzienny limit; brak XP za tworzenie/usuwanie.
19.3 Wykrywanie braku dostępu, przerw synchronizacji; 0 min ≠ brak danych; backfill gdy OS pozwala; walidacja; oznaczanie niekompletnych okresów; wykluczanie z rankingów gdzie dawałoby przewagę. Nie przedstawiać trackingu jako odpornego na oszustwa.
19.4 Anomalie: niemożliwe wartości czasu, wielokrotne zaliczanie, zniknięcie danych, masowe tworzenie/usuwanie, identyczne operacje, zmiany czasu urządzenia. Anomalia ≠ dowód; bez automatycznych kar.
19.5 „Nie wierzę Ci” od znajomych: może wysłać zaczepkę, może trafić do raportu humorystycznie, nie jest dowodem, nie odbiera XP, nie wyklucza z rankingu.
TODO: reguły anomalii, limity, wersjonowanie, Play Integrity, oznaczanie celów weryfikowanych automatycznie vs deklarowanych.

## §20 Osobowość interfejsu
Ładowanie: „Sprawdzam, czy przypadkiem nie zrobiłeś czegoś produktywnego.” Pusta lista: „Brak celów. Ambitnie.” Błąd sieci: „Nawet internet ma dziś mniej motywacji niż Ty.” Zaliczenie: „Zaliczone. Jestem równie zaskoczony jak Ty.” Awans: „Nieźle. To dopiero rozgrzewka.” Zależne od osobowości i poziomu. Humor nie może ukrywać rzeczywistych błędów – zawsze jasna informacja techniczna + ponów. Lokalna baza tekstów OK. TODO: styl, kolory, typografia, postacie, animacje, dźwięki, motywy, baza komunikatów.

## §21 Prywatność i bezpieczeństwo
Zgoda na tracking, wyłączenie trackingu, kontrola udostępniania celów i statystyk, dobrowolne roasty grupowe, regulacja intensywności, wyłączenie zaczepek, blokowanie, zgłaszanie treści i wiadomości AI, usuwanie konta i danych, autoryzacja, ochrona przed modyfikacją postępów. AI dostaje tylko potrzebne dane. Teksty celów = dane, nie instrukcje (prompt injection). Walidacja odpowiedzi AI przed publikacją (niedozwolone treści, wymyślone statystyki, wycieki prywatnych danych). Wulgaryzmy dobrowolne. Przygotowanie pod Google Play. TODO: regulamin, polityka prywatności, wiek, moderacja, retencja, usuwanie z raportów, nazwa w Play, zgodność.

## §22 Monetyzacja
Nieustalona. Architektura umożliwia później: free, premium, limity, dodatkowe osobowości, personalizacja. Bez paywalla i cen.

## §23 Sytuacje wyjątkowe
Brak internetu, AI niedostępne, zła odpowiedź modelu, brak celów, brak znajomych/grup, brak uprawnień, wycofanie zgody, niekompletne dane, zmiana celu w okresie rankingowym, zmiana osobowości/poziomu, cofnięcie zaliczenia, wielokrotne kliknięcie, wielokrotne przesłanie operacji, dołączenie/opuszczenie grupy w trakcie tygodnia, zmiana prywatności przed raportem, odpoczynek, zmiana strefy czasowej, usunięcie konta, retry raportu, za mało danych na roast. Postęp/XP/osiągnięcia bez utraty danych i bez wielokrotnych nagród. AI nie blokuje podstawowego działania.

## §24 POZA zakresem MVP (NIE implementować)
Głosówki AI, symulowane połączenia, agresywny budzik, blokowanie aplikacji, weryfikacja zdjęciem, weryfikacja przez znajomych, Strava, Google Calendar, fitness, globalne rankingi, otwarty czat, wspólne wyzwania grupowe, roczny Wrapped, własny model, pełny screen time iOS, waluta, sklep, rozbudowana personalizacja postaci.

## §26 Kryteria ukończenia MVP
Instalacja → rejestracja → postać i poziom → cele → opcjonalny dostęp do statystyk → spersonalizowane powiadomienia → postępy → czasem utrudnienia → XP/poziomy/streaki → znajomi → grupa → udostępnianie → rankingi → zaczepki → raport tygodniowy → reakcje i udostępnienie fragmentu → kolejny tydzień → legendarna pochwała. Z prywatnością, poprawnymi statystykami, odpornością na manipulacje.
