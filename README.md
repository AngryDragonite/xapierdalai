# XapierdalAI – MVP 1.0

> Twoje wymówki. Nasz materiał komediowy.

| Katalog | Zawartość |
|---|---|
| `shared/` | wspólne typy DTO (źródło; kopiowane przez `npm run sync:shared`) |
| `backend/` | NestJS 11 + Prisma 6 + PostgreSQL, prefiks `/api` |
| `mobile/` | React Native 0.88 (Android), natywny moduł `ScreenTime` w Kotlinie |
| `admin/` | panel admina (React + Vite), ten sam backend pod `/api/admin/*` |
| `docs/` | `SPEC.md`, `API.md`, `AGENTS.md`, notatki obszarów (`notes/`), prośby (`requests/`) |
| `TODO.md` | wszystkie nierozstrzygnięte decyzje i tymczasowe wartości |

Wymagany Node ≥ 20.19 (np. `nvm use 20.20`).

## Backend
```bash
cd backend
docker compose up -d          # PostgreSQL
cp .env.example .env          # uzupełnij JWT_SECRET, klucze AI, Firebase
npm run sync:shared
npm run db:deploy            # nakłada migracje z prisma/migrations (NIE używać prisma migrate dev ani db push)
npm run start:dev             # http://localhost:3000/api
npx jest                      # testy jednostkowe
```
Zmiana `schema.prisma`: `npm run db:migration -- nazwa_zmiany` (tworzy migrację i nakłada ją lokalnie; przeczytaj SQL przed commitem). Wdrożenie na serwer: `deploy/README.md`.
Bez kluczy AI aplikacja działa na lokalnych tekstach awaryjnych; bez Firebase powiadomienia są logowane.

## Mobile (Android)
```bash
cd mobile
npm run sync:shared
npx react-native start
adb reverse tcp:3000 tcp:3000  # telefon/emulator widzi backend pod localhost:3000 (powtórz po odłączeniu USB)
npx react-native run-android
npx jest && npx tsc --noEmit
```
Na komputerze z małą ilością RAM (np. 8 GB) buduj jedną architekturę i z limitem pamięci – pełny build 4 ABI potrafi zawiesić system:
```bash
cd android && ./gradlew assembleDebug --max-workers=2 -PreactNativeArchitectures=x86_64 "-Dorg.gradle.jvmargs=-Xmx1536m"
```
## Panel admina
```bash
cd backend
npm run admin:grant -- twoj@email.pl        # konto założone wcześniej w apce dostaje rolę ADMIN
cd ../admin
npm install
npm run dev                                 # http://localhost:5173 (proxy /api → localhost:3000)
```
Panel: użytkownicy (szukaj, dodaj, reset hasła, blokada, rola, usunięcie), cele (podgląd, edycja, postępy), powiadomienie na klik (AI albo własny tekst), legendarna pochwała na klik, grupy z generowaniem raportu na klik, kolejka moderacji, dziennik audytu.

## Dane demo i próbki AI (dopracowanie promptów)
```bash
cd backend
npm run demo:seed             # 6 fikcyjnych kont @demo.xapierdalai.test + cele, czas ekranu, grupy (kasuje i tworzy od nowa)
npm run demo:seed -- --delete # usuwa tylko dane demo
npm run demo:ai               # generuje powiadomienia, komentarze, zaczepki i raporty → docs/prompt-review/probki-*.md
```
Skrypty ruszają wyłącznie konta z domeną `@demo.xapierdalai.test` i ich grupy. Na konta demo można się zalogować w apce (hasło w `scripts/demo/seed-demo.ts`). `demo:ai` kosztuje kilkadziesiąt centów (Haiku + raporty); bez klucza xAI raporty idą przez Claude Sonnet tylko w tym procesie.

## Windows
- PostgreSQL: Docker Desktop (backend WSL2 działa sam) i `docker compose up -d` w `backend/` – baza pod `localhost:5432`; albo natywny instalator PostgreSQL.
- Android: `gradlew.bat` zamiast `./gradlew`.
- Trzymaj repo blisko korzenia dysku (np. `C:\dev\xapierdalai`) i włącz długie ścieżki (`git config --system core.longpaths true` + LongPathsEnabled w Windows) – natywny build RN przekracza limit 260 znaków.
- Końce linii pilnuje `.gitattributes` (LF w repo, CRLF tylko dla `*.bat`/`*.cmd`/`*.ps1`).

Push wymaga `android/app/google-services.json` (TODO). Statystyki użycia wymagają ręcznego przyznania „Dostęp do danych o użyciu” (opcjonalne).
