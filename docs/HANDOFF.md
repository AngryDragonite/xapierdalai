# XapierdalAI – podsumowanie ustaleń (handoff, 2026-12-07)

Plik dla nowej sesji Claude Code. Pamięć z poprzedniego konta (`~/.claude/projects/.../memory`) nie przechodzi
na nowe konto, więc wszystko, co ważne, jest tutaj. Na start nowej sesji: „Przeczytaj docs/HANDOFF.md, TODO.md i README.md”.

## Kim jest użytkownik / jak pracować
- Sam rozwija XapierdalAI (apka do roastowania wymówek + screen time). Pisze po polsku (bez polskich znaków) – **odpowiadać po polsku**.
- Windows 10, PowerShell. Testuje na fizycznym **Samsung Galaxy S20 FE (SM-G780F)** przez USB. Nie ma Maca ani konta Apple Developer.
- Feedback daje numerowanymi listami i prosi o dopisanie punktów do `TODO.md`. Lubi, gdy zrobione punkty są z TODO usuwane.
- Grafiki generuje sam w ChatGPT (w przeglądarce) wg promptów od Claude; Claude tnie arkusze i podpina pliki.

## Repo i środowisko
- Monorepo w **`D:\xap`** (przeniesione z `C:\Users\...\Desktop\programowanie\xapierdalai` – tam build RN padał na limicie 260 znaków ścieżki; stara kopia na C: nie ma nic, czego nie ma na D:, można ją usunąć).
- Foldery: `backend/` (NestJS 11 + Prisma 6 + PostgreSQL, prefiks `/api`), `mobile/` (React Native 0.88, **bez Expo**), `admin/` (React + Vite, panel admina), `shared/` (wspólne typy DTO → kopiowane przez `npm run sync:shared` do `backend/src/shared` i `mobile/src/shared`, tych kopii nie edytować ręcznie).
- Gałąź robocza: **`poprawki-po-tescie`** (main = `main`). Commity kończą się linią `Co-Authored-By: Claude ...`.
- Android SDK: `D:\Android\Sdk`, cache Gradle: `D:\gradle`, JDK 17. `ANDROID_HOME`, `JAVA_HOME`, `GRADLE_USER_HOME` ustawione na stałe. **Dysk C: jest prawie pełny** – duże rzeczy na D:.
- Klucz Firebase (service account backendu) leży w Pobranych, poza repo; ścieżka w `backend/.env` (`FIREBASE_SERVICE_ACCOUNT_PATH`). W `mobile/android/app/` **brakuje `google-services.json`** → telefon nie dostaje pushy (backend tylko loguje/zapisuje).
- Pliki na dysku mają mieszane końce linii (CRLF w części plików, repo normalizuje do LF przez `.gitattributes`). Przy edycjach skryptami uważać na `\r\n`.

### Uruchamianie (każde w osobnym terminalu)
```powershell
cd D:\xap\backend; docker compose up -d; npm run start:dev
```
```powershell
cd D:\xap\mobile; npx react-native start
```
```powershell
adb reverse tcp:3000 tcp:3000; adb reverse tcp:8081 tcp:8081
```
- `adb reverse` trzeba powtarzać po każdym podłączeniu kabla. Apka używa `http://localhost:3000/api` (`mobile/src/api/client.ts`).
- Przebudowa natywna tylko przy zmianach w Kotlinie/zależnościach: `npx react-native run-android --active-arch-only` (pierwszy build 5–15 min). Zmiany JS przeładowują się same.
- Panel admina: `cd D:\xap\admin; npm run dev` → http://localhost:5173 (proxy `/api` → localhost:3000).
- Testy: `mobile`: `npx jest` (62 testy), `npx tsc --noEmit`, `npx eslint src`; `backend`: `npx jest` (273 testy), `npx tsc --noEmit`; `admin`: `npx tsc -b`, `npx vite build`.
- Lint backendu ma setki starych błędów prettiera (cały backend nie jest sformatowany) – nie są nowe, nie ruszano.

### ⚠ Baza danych – WAŻNE
- W repo **nie ma folderu migracji** – baza była zakładana przez `prisma db push`. **Nie używać `prisma migrate dev`** (wykryje dryf i zaproponuje reset = utrata danych). Zmiany schematu nakładać przez `npx prisma db push`.
- Ostatnie zmiany schematu (rola, blokady, audyt, `legendaryPraisePending`, pola rozwiązania zgłoszeń) **nie są jeszcze nałożone na bazę**, bo Docker się zawiesił.

## Stan na koniec sesji (co trzeba zrobić najpierw)
1. Docker Desktop / WSL zawiesiły się (silnik zwracał 500, potem `wsl -l` wisiał) → baza niedostępna → w apce błędy „Błąd 500 HTTP_500: Refresh failed”. Naprawa (ręcznie, przez użytkownika):
   ```powershell
   wsl --shutdown
   ```
   ```powershell
   Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
   ```
   Jeśli dalej nie działa: restart komputera / zwolnienie miejsca na C: (tam są dane Dockera).
2. Potem: `cd D:\xap\backend; docker compose up -d; npx prisma db push; npm run start:dev`.
3. `npm run admin:grant -- <email konta z apki>` (w `backend/`) – nadaje rolę ADMIN (`--revoke` odbiera).
4. Przebudować apkę na telefonie (doszedł kod natywny: ikony aplikacji, WorkManager).
5. Przetestować na telefonie wszystko z sekcji „Zrobione w tej sesji” i panel admina.
6. `README.md` ma niescommitowaną poprawkę (`prisma db push` zamiast `migrate dev` w sekcji panelu admina) – scommitować.

## Zrobione w tej sesji (commity na `poprawki-po-tescie`)
- `5206be5` **Grafiki postaci**: 3 postacie × 4 nastroje (`GRANDMA`/`TRAINER`/`GENERAL` × `DISAPPOINTED`/`NEUTRAL`/`GRUDGING_RESPECT`/`FURIOUS`). Źródłowe arkusze 2×2 z ChatGPT: `assets-src/characters/*-sheet.webp`; pocięte PNG 512 px: `mobile/src/assets/characters/<postać>_<nastrój>.png`; skrypt: `scripts/cut-character-sheets.js` (wymaga `npm i sharp`). Użyte w `CharacterAvatar` (koło z obwódką w kolorze postaci), `IntroScreen`, `LegendaryPraiseModal`.
- `111ccba` **Własne popupy** (`mobile/src/components/Dialog.tsx`: `appAlert` o sygnaturze jak `Alert.alert`, plus `confirm`/`notify`/`choose`; `<DialogHost/>` w `App.tsx`; wszystkie `Alert.alert` podmienione, działa z trybem cenzury). **Własny nagłówek** (`components/AppHeader.tsx`, podpięty w `stackOptions` w `RootNavigator.tsx` dla wszystkich ekranów stosu). **Safe area** na zakładkach Screen Time / Ekipa / Raporty.
- `d0ead68` **Ikony aplikacji** (natywne `getAppIcon` w `ScreenTimeModule.kt` – base64 PNG, cache w pamięci i na dysku; komponent `components/AppIcon.tsx` w edytorze monitorowanych aplikacji i na liście Screen Time). **Automatyczna synchronizacja screen time**: na pierwszym planie przy starcie/powrocie/wejściu na zakładkę i co 5 min (throttle 1 min), ekran odświeża się sam po każdym syncu (`onScreenTimeSynced`); w tle WorkManager (`ScreenTimeSyncWorker.kt`, co 30 min, wymaga sieci) uruchamia ten sam kod JS jako headless task `ScreenTimeBackgroundSync` (zarejestrowany w `index.js`), włączany tylko przy zgodzie na śledzenie. Konfiguracja: `mobile/src/features/config.ts`.
- `ffcddd0` **Panel admina** (szczegóły niżej) + w apce obsługa legendarnej pochwały wysłanej z panelu (`RewardsProvider`: sprawdza `/gamification/legendary/pending` przy starcie, powrocie do apki i pushu `LEGENDARY_PRAISE`, po zamknięciu wysyła `ack`).
- Wcześniej (poprzednie commity): uruchamianie przez USB, poprawki po teście, **tryb z cenzurą**, zestaw ikon SVG zamiast emoji, porządki w TODO.

## Panel admina – jak jest zbudowany
- Decyzje: **jeden backend** (moduł `backend/src/admin/` pod `/api/admin/*`), **jedno repo (monorepo)**. Uzasadnienie: te same dane i reguły, jedna osoba, wspólne typy w `shared/`. Rozdzielać dopiero przy zespole/ruchu.
- Dostęp: zwykły login JWT + rola `ADMIN` w bazie sprawdzana przy każdym żądaniu (`AdminGuard`). Zablokowane konta (`bannedAt`) nie zalogują się ani nie odświeżą tokenu. Każda akcja zapisuje się w `AdminAuditLog`.
- Funkcje: przegląd (statystyki), użytkownicy (szukaj, dodaj z hasłem tymczasowym, reset hasła, blokada/odblokowanie, nadanie/odebranie admina, usunięcie), **powiadomienie jednym kliknięciem** (generowane przez AI dla wybranego triggera, z pominięciem dziennego limitu, albo własny tytuł+treść), **legendarna pochwała jednym kliknięciem**, cele użytkownika (lista, szczegóły z postępami, edycja pól, usunięcie), grupy z **generowaniem raportu jednym kliknięciem** (domyślnie bieżący tydzień; istniejący raport tygodnia jest nadpisywany), kolejka moderacji (odrzuć / usuń treść / ostrzeż autora pushem / zablokuj autora), dziennik audytu.
- Front: `admin/src` – `App.tsx` (login + routing po hashu), `api.ts` (tokeny w sessionStorage, odświeżanie przy 401), `pages/*`. Ciemny motyw jak apka (#0E0E11, akcent #FF4D2E).

## Ustalenia produktowe / UI (trzymać się ich)
- **Nie zmyślać danych.** Brak danych = postać żartuje w swoim stylu („Brak danych – czy może brak chęci do roboty?”), bez technicznych dopisków typu „tekst ogólny – nie analiza twoich danych”.
- **Tryb z cenzurą**: mocne przekleństwa z jedną gwiazdką w rdzeniu („k*rwa”, „ch*j”), łagodne (cholera, kurde, dupa) bez zmian; działa przez wspólny komponent `Text`; zapis per urządzenie. Nowe teksty w UI zawsze przez `components/Text`.
- **Spójny wygląd**: własne ikony SVG (`components/Icon.tsx`: liniowe, 24×24, kreska 2 px, zaokrąglone końce, kolor z motywu) zamiast emoji w UI; awatary-zwierzaki użytkownika i emoji reakcji w raportach zostają (to treść). Własne popupy i nagłówki zamiast natywnych.
- Akcenty postaci: babcia `#C99BFF`, trener `#FF4D2E`, generał `#8DBF4B`; tło `#0E0E11`.
- Nie można reagować na własne wpisy w aktywności (wymuszone w backendzie).
- **Google Play**: przekleństwa są dozwolone przy uczciwej klasyfikacji IARC (realnie PEGI 16/18); wymagane regulamin i polityka prywatności, zgłaszanie treści AI (jest), moderacja (panel), info przed Usage Access (jest w onboardingu). Największe ryzyko: wulgarna nazwa „XapierdalAI” w tytule sklepu – sugestia: łagodniejsza nazwa w sklepie, marka w apce.
- **iOS**: poza zakresem (mierzenie screen time na iOS wyłączone, brak Maca; ewentualnie kiedyś EAS Build + płatne konto Apple).

## Prompty do grafik (ChatGPT)
Najlepiej działa arkusz 2×2 na postać (1024×1024), w jednej rozmowie: najpierw babcia, potem „Great. Now make an identical sheet… for: <trener/generał>”. Kolejność komórek: lewy górny DISAPPOINTED, prawy górny NEUTRAL, lewy dolny GRUDGING_RESPECT, prawy dolny FURIOUS. Wspólny styl:
```
Mobile app mascot, bold flat vector cartoon, thick clean dark outlines, limited palette, subtle cel shading,
expressive exaggerated faces, humorous and slightly sarcastic vibe, like premium stickers. Must read well at
small sizes inside a circle avatar on a dark app background. Plain transparent background (if not possible,
solid flat #0E0E11). No borders, no dividing lines, no text, no labels, no logo.
```
Opisy postaci: babcia – siwy kok, okrągłe okulary na czubku nosa, lawendowy sweter, perłowe kolczyki; trener – umięśniony, ~40 lat, pomarańczowo-czerwona opaska, gwizdek na sznurku, tank top; generał – czapka z gwiazdą, gęste siwe wąsy, medale, oliwkowy mundur. Gotowe arkusze wrzucić do `assets-src/characters/` i pociąć skryptem.

## Otwarte (pełna lista w `TODO.md`, sekcja „Poprawki po pierwszym teście na telefonie”)
1. Regulamin i polityka prywatności (treść, hosting, linki w rejestracji i ustawieniach konta) – wymagane przez Google Play.
2. Domyślne awatary użytkownika (dziś emoji wybrane przez użytkownika).
3. Panel admina – dalej: 2FA i krótsze sesje adminów, hosting panelu, zgłaszanie nazw grup, edycja checkpointów/postępów.
4. Push: dodać `google-services.json` (Firebase) do `mobile/android/app/`; tapnięcie pushy `LEGENDARY_PRAISE`/`ADMIN_MESSAGE`/`MODERATION_WARNING` tylko otwiera apkę.
5. Sync w tle do sprawdzenia na telefonie (w buildzie debug wymaga Metro; Samsung może usypiać zadania przy oszczędzaniu baterii).
Niżej w `TODO.md` są starsze sekcje z decyzjami biznesowymi ze specyfikacji (`docs/SPEC.md`, `docs/API.md`, `docs/AGENTS.md`).
