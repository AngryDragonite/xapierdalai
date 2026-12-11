# Production image of the NestJS backend. Built by GitHub Actions (.github/workflows/deploy.yml),
# pushed to GHCR and pulled on the VPS (deploy/docker-compose.prod.yml).
# Local test: docker build -t xapierdalai-backend backend
# src/shared is a committed copy of shared/src (CI checks it is in sync), so the build context is backend/ alone.

FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY . .
RUN npx prisma generate && npx nest build \
  && npm prune --omit=dev --ignore-scripts --no-audit --no-fund \
  && npx prisma generate

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=build --chown=node:node /app/package.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/prisma ./prisma
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/scripts/grant-admin.js ./scripts/grant-admin.js
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://localhost:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Applies pending migrations (prisma/migrations), then starts the API. One backend instance only.
CMD ["sh", "-c", "node_modules/.bin/prisma migrate deploy && exec node dist/main"]
