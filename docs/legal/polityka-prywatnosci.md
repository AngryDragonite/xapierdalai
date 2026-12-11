# Polityka prywatności XapierdalAI – SZKIC

> **Szkic do dopracowania, nie porada prawna.** Treść opisuje to, co aplikacja robi dziś (stan kodu z 2026-12-08).
> Miejsca oznaczone **[DO UZUPEŁNIENIA]** wymagają danych albo decyzji, **[DO SPRAWDZENIA]** – weryfikacji
> (np. w umowach dostawców). Przed publikacją warto, żeby przejrzał to ktoś znający RODO.
> Lista otwartych decyzji jest na końcu dokumentu.

Obowiązuje od: **[DO UZUPEŁNIENIA – data]**

## 1. Kto odpowiada za Twoje dane

Administratorem danych jest **[DO UZUPEŁNIENIA – imię i nazwisko / nazwa firmy, adres]** („my”).
Kontakt w sprawach danych osobowych: **[DO UZUPEŁNIENIA – e-mail, np. prywatnosc@domena]**.

XapierdalAI to aplikacja, która pomaga realizować cele i ograniczać czas przed ekranem, komentując Twoje postępy
w humorystyczny, sarkastyczny sposób (teksty generuje sztuczna inteligencja).

## 2. Jakie dane zbieramy

**Konto**
- adres e-mail, nazwa użytkownika, hasło (przechowujemy wyłącznie jego zabezpieczony skrót – nie znamy Twojego hasła),
- wiek podany przy rejestracji (sama liczba lat, bez daty urodzenia),
- wybrany awatar, postać (babcia / trener / generał), poziom roastu i pozostałe ustawienia aplikacji.

**Cele i postępy**
- cele, ich etapy, terminy, wpisy postępów, dni odpoczynku,
- dane grywalizacji: punkty doświadczenia, poziom, serie, osiągnięcia.

**Czas przed ekranem (tylko jeśli się zgodzisz)**
Jeśli włączysz śledzenie i nadasz aplikacji systemowy „Dostęp do danych o użyciu”, odczytujemy dane **wyłącznie dla
aplikacji, które sam wybierzesz** do monitorowania:
- identyfikator i nazwa aplikacji, łączny czas jej używania w danym dniu, liczba uruchomień, najdłuższa sesja,
  rozkład czasu na godziny i czas użycia w nocy,
- losowy identyfikator instalacji (żeby łączyć dane z kilku urządzeń).

Nie odczytujemy treści innych aplikacji, wiadomości, zdjęć, lokalizacji ani kontaktów.

**Funkcje społecznościowe**
- znajomi, zaproszenia, blokady, grupy, w których jesteś,
- reakcje, zaczepki (wybrane z gotowych szablonów lub wygenerowane przez AI), wpisy w aktywności,
- tygodniowe raporty grup, w których się pojawiasz, i reakcje na nie,
- zgłoszenia treści, które wysyłasz, oraz zgłoszenia dotyczące Ciebie.

**Teksty generowane przez AI** – komentarze, powiadomienia i raporty przygotowane dla Ciebie (zapisujemy je, żeby nie
powtarzać żartów i móc rozpatrywać zgłoszenia).

**Dane techniczne**
- token urządzenia do powiadomień push,
- dane sesji logowania (tokeny odświeżania),
- jednorazowe kody do zmiany hasła (zapisujemy tylko ich zabezpieczony skrót; kod wygasa po 15 minutach),
- logi serwera (m.in. adres IP, czas i rodzaj żądania, błędy) – **[DO UZUPEŁNIENIA – czy i jak długo przechowywane]**.

## 3. Po co i na jakiej podstawie

| Cel | Podstawa (RODO) |
|---|---|
| Założenie i prowadzenie konta, cele, postępy, grywalizacja, komentarze AI, powiadomienia, funkcje społecznościowe | wykonanie umowy – art. 6 ust. 1 lit. b (regulamin) |
| Czas przed ekranem | zgoda – art. 6 ust. 1 lit. a (możesz ją w każdej chwili wycofać w aplikacji lub w ustawieniach Androida) |
| Udział w roastach grupowych i raportach grupy | zgoda / Twoje ustawienie prywatności – art. 6 ust. 1 lit. a **[DO SPRAWDZENIA – czy wystarczy lit. b]** |
| Weryfikacja wieku (od 16 lat; 16–17 – obowiązkowa cenzura przekleństw) | obowiązek prawny i uzasadniony interes – art. 6 ust. 1 lit. c i f |
| Bezpieczeństwo, wykrywanie oszustw w punktacji, moderacja zgłoszonych treści, blokowanie kont | uzasadniony interes – art. 6 ust. 1 lit. f |
| E-maile z kodem do zmiany hasła | wykonanie umowy – art. 6 ust. 1 lit. b |

Nie wysyłamy e-maili marketingowych. **[DO UZUPEŁNIENIA – jeśli kiedyś newsletter: osobna zgoda]**

## 4. Sztuczna inteligencja i profilowanie

Żeby komentarz był „o Tobie”, przekazujemy dostawcy modelu AI wybrane fakty: nazwy i postęp Twoich celów oraz ich etapów,
serie i poziom, czas w monitorowanych aplikacjach, wybraną postać i poziom roastu, a w raportach grup – nazwy
użytkowników i dane członków grupy w zakresie, na jaki pozwalają ich ustawienia prywatności.
**Nie przekazujemy** adresu e-mail, hasła ani wieku.

To profilowanie w rozumieniu RODO, ale nie podejmujemy na jego podstawie decyzji wywołujących wobec Ciebie skutki
prawne (art. 22 RODO nie ma zastosowania) – AI tylko pisze teksty.

Dostawcy AI: **Anthropic** (model Claude) **[DO SPRAWDZENIA – czy xAI (Grok) zostaje do raportów]**.
Według warunków API tych dostawców dane z zapytań nie są używane do trenowania modeli **[DO SPRAWDZENIA w aktualnych umowach]**.

## 5. Komu przekazujemy dane

**Dostawcy usług (podmioty przetwarzające, działają na nasze zlecenie):**
- hosting serwera i bazy danych – **[DO UZUPEŁNIENIA – np. Hetzner / OVH, kraj]**,
- Google Firebase Cloud Messaging – dostarczanie powiadomień push,
- Brevo (Francja) **[DO SPRAWDZENIA – pełna nazwa spółki z umowy]** – wysyłka e-maili z kodem do zmiany hasła,
- Anthropic **[i xAI]** – generowanie tekstów AI (punkt 4),
- **[DO UZUPEŁNIENIA – narzędzie do zbierania błędów / analityki, jeśli dojdzie, np. Sentry]**.

**Inni użytkownicy** widzą to, co wynika z Twoich ustawień prywatności: nazwę, awatar, poziom i rangę, tytuły tygodnia,
cele i postępy zgodnie z ich widocznością, czas przed ekranem zgodnie z ustawieniem widoczności, reakcje i zaczepki,
a członkowie Twoich grup – raporty i rankingi grupy.

**Organy publiczne** – tylko gdy wymaga tego prawo.

Nie sprzedajemy Twoich danych.

## 6. Przekazywanie danych poza EOG

Część dostawców (Google, Anthropic **[i xAI]**) ma siedzibę w USA. Przekazanie odbywa się na podstawie decyzji
Komisji Europejskiej o odpowiednim stopniu ochrony (EU-US Data Privacy Framework) albo standardowych klauzul umownych
**[DO SPRAWDZENIA dla każdego dostawcy]**.

## 7. Jak długo przechowujemy dane

- Dane konta, celów, postępów, czasu przed ekranem i teksty AI – do usunięcia konta.
- Po wycofaniu zgody na śledzenie czasu przed ekranem: nowe dane nie są zbierane; wcześniej zebrane
  **[DO UZUPEŁNIENIA – dziś zostają do usunięcia konta; decyzja: usuwać od razu?]**.
- Tokeny sesji – do 30 dni od wydania; kody do zmiany hasła – ważne 15 minut.
- Kopie zapasowe – **[DO UZUPEŁNIENIA – np. do 30 dni]**.
- Logi serwera – **[DO UZUPEŁNIENIA – np. do 30 dni]**.
- Zgłoszenia i decyzje moderacji – **[DO UZUPEŁNIENIA]**.

**Usunięcie konta** (w aplikacji: Profil → Ustawienia konta → Usuń konto albo przez stronę
**[DO UZUPEŁNIENIA – URL strony usuwania konta, wymagany przez Google Play]**) usuwa od razu Twoje konto i wszystkie
powiązane dane: cele, postępy, czas przed ekranem, teksty AI, znajomości, członkostwa w grupach, reakcje i zaczepki.
Jeśli byłeś właścicielem grupy, przechodzi ona na najdłużej obecnego członka. **[DO UZUPEŁNIENIA – opublikowane już
raporty grup mogą zawierać Twoją nazwę – decyzja: anonimizować przy usunięciu konta?]**

## 8. Twoje prawa

Masz prawo do: dostępu do danych i ich kopii, sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia danych
(eksport w formacie JSON – **[DO UZUPEŁNIENIA – w aplikacji / na prośbę mailową]**), sprzeciwu wobec przetwarzania
opartego na uzasadnionym interesie oraz wycofania zgody w dowolnym momencie (bez wpływu na wcześniejsze przetwarzanie).

Wnioski wyślij na **[DO UZUPEŁNIENIA – e-mail]** – odpowiemy w ciągu miesiąca.

Możesz też złożyć skargę do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa, uodo.gov.pl).

## 9. Wiek użytkowników

Aplikacja jest dla osób, które ukończyły **16 lat**. Przy rejestracji pytamy o wiek; osobom poniżej 16 lat nie
zakładamy konta. Do ukończenia 18 lat przekleństwa w aplikacji są zawsze wygwiazdkowane. Jeśli dowiemy się, że konto
założyła osoba poniżej 16 lat, usuniemy je.

## 10. Bezpieczeństwo

Połączenia z serwerem są szyfrowane (HTTPS). Hasła i kody do zmiany hasła przechowujemy wyłącznie jako zabezpieczone
skróty. Dostęp do panelu administracyjnego mają tylko upoważnione osoby, a każde ich działanie jest zapisywane.
**[DO UZUPEŁNIENIA – 2FA dla administratorów, kopie zapasowe szyfrowane?]**

## 11. Uprawnienia aplikacji na telefonie

- **Powiadomienia** – żeby postać mogła Cię zaczepiać; możesz je wyłączyć w aplikacji lub w Androidzie.
- **Dostęp do danych o użyciu** (opcjonalny) – tylko do mierzenia czasu w wybranych aplikacjach (punkt 2).
- **Internet** – komunikacja z naszym serwerem.

## 12. Zmiany polityki

O istotnych zmianach poinformujemy w aplikacji **[DO UZUPEŁNIENIA – i/lub e-mailem]** przed ich wejściem w życie.

---

## Notatki dla autora (do usunięcia przed publikacją)

Otwarte decyzje / rzeczy do sprawdzenia:
1. Dane administratora i adres kontaktowy (przy koncie prywatnym w Google Play adres i tak będzie publiczny przy monetyzacji – patrz `docs/ROADMAP.md`).
2. Hosting VPS (nazwa, kraj) i czy logi nginx / kopie zapasowe są przechowywane – okresy retencji.
3. Czy xAI (Grok) zostaje do raportów, czy wszystko idzie przez Anthropic (`AI_PROVIDER_REPORT` w `backend/.env`).
4. Sprawdzić u Anthropic / Google / xAI: DPF albo SCC, brak trenowania na danych z API, umowy powierzenia (DPA).
5. Brevo: umowa powierzenia (DPA) w panelu Brevo.
6. Wycofanie zgody na screen time – czy kasować zebrane dane od razu (dziś zostają; `users.service.ts`).
7. Opublikowane raporty grup po usunięciu konta – anonimizować? (dziś zostają; `TODO.md`, backend-core §21).
8. Eksport danych – backend ma `GET /api/me/export`, w apce nie jest jeszcze pokazany.
9. Strona WWW do usuwania konta (wymóg Google Play) – do zrobienia w etapie 3 (`docs/ROADMAP.md`).
10. Analityka / Sentry – jeśli dojdą, dopisać do punktu 5 i formularza „Bezpieczeństwo danych” w Play Console.
11. Formularz „Bezpieczeństwo danych” w Play Console musi być zgodny z tym dokumentem (te same kategorie danych i cele).
