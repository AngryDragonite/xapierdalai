# Requests from backend-core

## Jest config (backend/package.json – integrator)
`@nestjs/jwt` 12 is ESM-only (`"type": "module"`) like `@nestjs/schedule`. Please extend
`transformIgnorePatterns` to `"node_modules/(?!(@nestjs/schedule|@nestjs/jwt|cron)/)"`. Until then
`src/auth/auth.service.spec.ts` uses `jest.mock('@nestjs/jwt')` backed by `jsonwebtoken`.

## tsconfig.build.json (integrator)
Exclude test helpers from the build: add `"src/**/testing/**"` and `"**/*.test-setup.ts"` to `exclude`.

## .env / .env.example (integrator)
`JWT_REFRESH_SECRET` is not used (refresh tokens are opaque random strings stored as sha256). Optional new
`CORS_ORIGIN` (comma-separated) read by `main.ts`; default allows all origins.

## FYI backend-ai
Full `AppModule` boot fails: "Nest can't resolve dependencies of the AiContextBuilder (PrismaService, ?)" –
`GamificationService` is undefined at runtime (likely circular import or `import type`).
