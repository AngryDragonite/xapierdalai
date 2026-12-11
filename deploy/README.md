# Wdrożenie na VPS

Schemat: push do `main` → GitHub Actions: testy (`ci.yml`) → obraz backendu do GHCR → SSH na VPS → `docker compose pull && up -d` → panel admina kopiowany do `/var/www/xapierdalai/admin`.
nginx i certbot działają bezpośrednio na serwerze, nie w Dockerze.

| Plik | Do czego |
|---|---|
| `.github/workflows/ci.yml` | testy przy każdym PR/pushu (backend + e2e na świeżej bazie, mobile, admin) |
| `.github/workflows/deploy.yml` | wdrożenie po merge'u do `main` (lub ręcznie: Actions → Deploy → Run workflow) |
| `backend/Dockerfile` | obraz produkcyjny backendu; przy starcie `prisma migrate deploy` |
| `deploy/docker-compose.prod.yml` | Postgres + backend na serwerze (workflow kopiuje go przy każdym wdrożeniu) |
| `deploy/.env.production.example` | wzór `/opt/xapierdalai/.env` |
| `deploy/nginx/xapierdalai.conf` | nginx: `api.<domena>` i `admin.<domena>` |
| `deploy/backup-db.sh` | codzienny zrzut bazy (workflow kopiuje go na serwer) |

## Jednorazowa konfiguracja serwera (Ubuntu 24.04)

Poniżej `example.com` = Twoja domena, `deploy` = użytkownik na serwerze (np. `ubuntu` z OVH).

1. **DNS** (u rejestratora): rekordy `A` dla `api.example.com` i `admin.example.com` → IP serwera.
2. **Podstawy bezpieczeństwa**
   ```sh
   sudo apt update && sudo apt upgrade -y
   sudo apt install -y nginx certbot python3-certbot-nginx apache2-utils fail2ban unattended-upgrades
   sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
   ```
   Logowanie SSH tylko kluczem: w `/etc/ssh/sshd_config` ustaw `PasswordAuthentication no` i `PermitRootLogin no`, potem `sudo systemctl restart ssh` (najpierw sprawdź, że logowanie kluczem działa!).
   Uwaga: Docker omija ufw przy opublikowanych portach – dlatego backend słucha tylko na `127.0.0.1:3000`, a Postgres nie ma opublikowanego portu.
3. **Docker**: instalacja wg https://docs.docker.com/engine/install/ubuntu/, potem `sudo usermod -aG docker deploy` i ponowne zalogowanie.
4. **Swap 2 GB** (zabezpieczenie przy aktualizacjach):
   ```sh
   sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```
5. **Katalogi i sekrety**
   ```sh
   sudo mkdir -p /opt/xapierdalai/secrets /var/www/xapierdalai
   sudo chown -R deploy:deploy /opt/xapierdalai /var/www/xapierdalai
   cd /opt/xapierdalai
   nano .env            # treść z deploy/.env.production.example, uzupełniona
   chmod 600 .env
   # klucz konta serwisowego Firebase (z komputera): scp firebase.json deploy@IP:/opt/xapierdalai/secrets/firebase-service-account.json
   sudo chown -R 1000:1000 secrets && sudo chmod 700 secrets && sudo chmod 600 secrets/*   # kontener działa jako uid 1000
   ```
   Hasła: `openssl rand -hex 24` (Postgres), `openssl rand -hex 48` (`JWT_SECRET`).
6. **nginx + HTTPS**
   ```sh
   sudo cp xapierdalai.conf /etc/nginx/sites-available/   # z deploy/nginx/, z podmienioną domeną
   sudo ln -s /etc/nginx/sites-available/xapierdalai.conf /etc/nginx/sites-enabled/
   sudo htpasswd -c /etc/nginx/xapierdalai-admin.htpasswd admin   # dodatkowe hasło do panelu
   sudo nginx -t && sudo systemctl reload nginx
   sudo certbot --nginx -d api.example.com -d admin.example.com    # certyfikaty odnawiają się same
   ```
7. **Klucz SSH dla GitHub Actions** (osobny, tylko do wdrożeń):
   ```sh
   ssh-keygen -t ed25519 -N '' -f ~/gh-deploy -C github-actions   # na serwerze
   cat ~/gh-deploy.pub >> ~/.ssh/authorized_keys
   cat ~/gh-deploy           # → sekret VPS_SSH_KEY, potem: rm ~/gh-deploy ~/gh-deploy.pub
   ```
   Na swoim komputerze: `ssh-keyscan <IP serwera>` → wynik jako sekret `VPS_KNOWN_HOSTS`.
8. **GitHub** → repo → Settings → Secrets and variables → Actions:
   - Secrets: `VPS_SSH_KEY`, `VPS_KNOWN_HOSTS`
   - Variables: `VPS_HOST` (IP lub domena), `VPS_USER` (`deploy`), opcjonalnie `VPS_PORT`
   
   Dopóki `VPS_HOST` nie jest ustawione, workflow robi testy i obraz, a krok wdrożenia jest pomijany.
9. **Pierwsze wdrożenie**: Actions → Deploy → Run workflow (albo merge do `main`). Potem sprawdź `https://api.example.com/api/health` → `{"status":"ok"}`.
10. **Admin**: zarejestruj się w apce, potem na serwerze:
    ```sh
    cd /opt/xapierdalai && docker compose -f docker-compose.prod.yml exec backend node scripts/grant-admin.js twoj@email
    ```
11. **Kopie zapasowe**: `crontab -e` → `30 3 * * * /opt/xapierdalai/backup-db.sh >> /opt/xapierdalai/backups/backup.log 2>&1`.
    To kopie na tym samym dysku – dodatkowo kopiuj `backups/` poza serwer (np. `rclone` do OVH Object Storage / Backblaze B2).

## Na co dzień

- Logi: `docker compose -f docker-compose.prod.yml logs -f backend`
- Wdrożona wersja: `BACKEND_TAG` w `/opt/xapierdalai/.env` (SHA commita).
- **Wycofanie wersji**: w `.env` ustaw `BACKEND_TAG=<starszy SHA>` i `docker compose -f docker-compose.prod.yml up -d`. Obrazy z ostatnich 14 dni zostają na serwerze. Uwaga: migracje bazy się nie cofają – starsza wersja musi działać z nowszym schematem.
- Przywrócenie bazy: komenda w nagłówku `backup-db.sh`.

## Zmiany schematu bazy (od teraz migracje)

Na produkcji działa tylko `prisma migrate deploy`. Lokalnie zamiast `prisma db push`:
```sh
cd backend
npm run db:migration -- krotka_nazwa_zmiany   # tworzy prisma/migrations/<data>_<nazwa>/migration.sql i stosuje lokalnie
```
Przeczytaj wygenerowany SQL przed commitem (zmiana nazwy kolumny wychodzi jako DROP + ADD = utrata danych – wtedy popraw SQL ręcznie).
CI sprawdza, czy migracje odpowiadają `schema.prisma`. Nadal nigdy `prisma migrate dev`.
