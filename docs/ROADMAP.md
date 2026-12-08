# XapierdalAI – plan wydania w Google Play i marketingu

Ustalone 2026-12-08. Szczegółowe poprawki apki są w `TODO.md` (sekcja „Poprawki po pierwszym teście na telefonie”).
Koszty i stawki są orientacyjne – sprawdzić przy zakupie.

## Braki wykryte w kodzie (wymagane do publicznego wydania)
1. **Reset hasła przez e-mail** – dziś hasło resetuje tylko admin w panelu. Potrzebny endpoint + ekran w apce + poczta transakcyjna (np. Resend / Brevo, darmowe na start).
2. **Build release** – podpisywany kluczem debug (`android/app/build.gradle`), API pod `http://localhost:3000/api` (`mobile/src/api/client.ts`). Potrzebne: własny upload key + Play App Signing, AAB, adres produkcyjny (HTTPS), R8.
3. **Migracje bazy** – brak folderu migracji (baza zakładana `prisma db push`). Przed produkcją: migracja bazowa (baseline), na serwerze tylko `prisma migrate deploy`.
4. **Ograniczanie zapytań i kosztów AI** – brak rate limitingu w API (np. `@nestjs/throttler`), brak limitu wywołań AI na użytkownika; ustawić też limit wydatków w konsoli Anthropic.
5. **Wymogi Google Play** – strona WWW do usuwania konta (oprócz opcji w apce), formularz „Bezpieczeństwo danych”, ankieta IARC, grupa docelowa; nowe konto prywatne: **test zamknięty z min. 12 testerami przez 14 dni** przed dostępem do produkcji.
6. **Minimalny wiek** – RODO w Polsce: zgoda na przetwarzanie danych od 16 lat. Propozycja: < 16 nie zakłada konta, 16–17 obowiązkowa cenzura (TODO 8).
7. **Operacje** – kopie zapasowe bazy poza VPS, monitoring dostępności, zbieranie błędów (Sentry / Crashlytics), analityka retencji.
8. **Panel admina w internecie** – 2FA albo ograniczenie dostępu w nginx (lista IP / dodatkowe hasło) przed wystawieniem.
9. **Formalności przy zarabianiu** – przy monetyzacji Google (DSA) pokazuje w sklepie adres i kontakt sprzedawcy (konto prywatne = adres domowy, ewentualnie wirtualne biuro). Podatki / forma działalności – skonsultować z księgowym.
10. **Nazwa a reklamy** – Meta i Google nie przepuszczają przekleństw w reklamach; łagodniejsza nazwa w sklepie ułatwia i recenzję, i płatne kampanie.

## Etapy

### Etap 0 – od razu (1–2 dni)
- [ ] Konto dewelopera Google Play (25 USD jednorazowo) – weryfikacja tożsamości trwa kilka dni.
- [ ] Domena + VPS.
- [ ] Decyzje: nazwa w sklepie, minimalny wiek, start bez subskrypcji.

### Etap 1 – apka gotowa dla testerów (~1–2 tyg.)
- [ ] Czytelne komunikaty błędów (TODO 6).
- [ ] Wiek przy rejestracji + 3 poziomy cenzury (TODO 8, 9).
- [ ] Reset hasła mailem.
- [ ] Regulamin i polityka prywatności (TODO 1).
- [ ] Sprawdzenie na telefonie: pushe, synchronizacja w tle (TODO 4, 5).
- [ ] Dopracowanie promptów: próbki na każdą kombinację wyzwalacz × postać × poziom, przegląd, poprawki.
- [ ] Ikona apki: adaptacyjna (warstwy), 512 px do sklepu, monochromatyczna ikonka powiadomień.
- Może poczekać: awatary (TODO 2), kafelki w panelu (TODO 7), edycja postępów / zgłaszanie nazw grup w panelu. Decyzje biznesowe ze specyfikacji – na start zostają obecne wartości tymczasowe.

### Etap 2 – produkcja (~1 tydz., równolegle z etapem 1)
- [ ] VPS: Docker Compose (Postgres + backend + statyczny panel admina).
- [ ] nginx + Let's Encrypt (np. `api.<domena>`, `admin.<domena>` z ograniczonym dostępem).
- [ ] Migracja bazowa Prismy, kopie zapasowe (cron, poza VPS), monitoring, Sentry, rate limiting.
- [ ] GitHub Actions: testy przy PR; wdrożenie backendu i panelu po merge'u do `main`; build AAB i wysyłka na ścieżkę testów wewnętrznych w Play.

### Etap 3 – sklep (kilka dni, równolegle z etapem 2)
- [ ] Regulamin, polityka prywatności i strona usuwania konta na domenie.
- [ ] Bezpieczeństwo danych, IARC, grupa docelowa.
- [ ] Wpis w sklepie: opisy, zrzuty ekranu, grafika 1024×500.
- [ ] Opis użycia danych o aplikacjach (Usage Access) w formularzu – informacja w onboardingu już jest.

### Etap 4 – testy zamknięte (min. 14 dni)
- [ ] Testy wewnętrzne (bez recenzji, szybkie iteracje), potem test zamknięty.
- [ ] W tym czasie: poprawki z uwag testerów, konto IG/TikTok, 15–20 postów na zapas.

### Etap 5 – premiera i start marketingu
- Termin realnie: koniec stycznia / początek lutego 2027. Ambitny cel: **Blue Monday 18.01.2027** (porzucane postanowienia noworoczne) – wymaga startu testu zamkniętego przed świętami.

### Etap 6 – po premierze
- v1.1: „wyrzucanie” z aplikacji (niżej).
- v1.2: subskrypcje.
- Płatne reklamy, gdy posty organiczne pokażą, który przekaz działa.

## Testerzy
- 12 osób z Androidem przez 14 dni bez przerwy, każda zapisana na test kontem Google – najprościej Google Group jako lista testerów. Zapas: 15–20 osób.
- Najlepiej znajomi i rodzina (apka po polsku i społecznościowa – od razu przetestują grupy, rankingi, raporty).
- Wymiany testerów (np. r/AndroidClosedTesting) i płatne usługi tylko jako uzupełnienie – przy wniosku o produkcję Google pyta o przebieg testów.
- Kanał na uwagi: formularz albo grupa na Messengerze / Discordzie.

## „Wyrzucanie” z aplikacji (v1.1)
- Android nie pozwala zamknąć cudzej apki. Sposób: usługa w tle sprawdza apkę na wierzchu (dane o użyciu już mamy) → po przekroczeniu limitu pełnoekranowy roast od postaci → „Wracam do życia” przenosi na ekran główny.
- Tryb losowy: wyrzucanie w losowych momentach z zabawnym powiadomieniem (opcja do włączenia).
- Wymaga: uprawnienia „wyświetlanie nad innymi aplikacjami” + usługi pierwszoplanowej zadeklarowanej i uzasadnionej w Play Console. Samsung może usypiać usługę.
- Accessibility Service – pewniejsze, ale Google bardzo ostro sprawdza jego użycie; unikać.
- Wiadomość na grupie („X siedział 47 min na IG, musiałem go wyrzucić”) – tylko jeśli użytkownik sam to włączy.
- Po premierze, bo: łatwiejsza pierwsza recenzja + druga fala marketingu.

## Subskrypcje (do omówienia)
- Tylko przez Google Play Billing (prowizja 15%), backend musi potwierdzać zakupy u Google.
- Start za darmo, subskrypcja w v1.2 po zmierzeniu retencji.
- Kandydaci na płatne funkcje: losowe wyrzucanie, dodatkowe postacie, „zamrożenie” serii, bez limitu „roastuj mnie”, rozszerzone raporty.

## Marketing (strategia memowa – do omówienia)
- Instagram (Reels) + TikTok – te same krótkie filmy w obu miejscach. Strona na FB potrzebna do reklam Meta.
- Reklamy: test np. 20–30 zł/dzień przez tydzień, mierzyć koszt instalacji. Bez przekleństw w treści reklam.

## Koszty (orientacyjnie)
| Pozycja | Koszt |
|---|---|
| Konto Google Play | 25 USD jednorazowo |
| VPS (np. Hetzner / OVH) | ok. 25–60 zł/mies. |
| Domena | ok. 50–150 zł/rok |
| Maile, Sentry, monitoring | 0 zł (darmowe plany) |
| AI | do policzenia z tokenów w bazie (`AiMessage`) |
| Reklamy | budżet testowy np. 300–1000 zł |

## Pomysły
- Generator roastów na stronie WWW (wymówka → odpowiedź babci): ruch z wyszukiwarki, udostępnianie, zbieranie maili testerów. Wymaga limitu zapytań.
- Karta tygodnia do Instagram Stories („Babcia ocenia Twój tydzień”) ze znakiem wodnym i kodem zaproszenia – rozbudowa istniejącej karty do udostępniania.
- Zaproszenie do grupy linkiem otwierającym apkę, z roastem na powitanie.
- Zakłady w grupie („nie wytrzymasz bez TikToka do piątku”) – przegrany dostaje roast na grupie.
- Widżet na ekran główny z miną postaci (nastroje już są).
