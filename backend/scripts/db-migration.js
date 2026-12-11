#!/usr/bin/env node
/**
 * Creates a Prisma migration from changes in prisma/schema.prisma and applies it to the local database.
 * Replaces `prisma db push` and `prisma migrate dev` (the latter can reset the database).
 *
 * Usage (from backend/, local Postgres running): npm run db:migration -- add_user_gender
 *
 * Steps: 1) apply pending migrations (e.g. pulled from git), 2) diff the local database against
 * schema.prisma, 3) write prisma/migrations/<timestamp>_<name>/migration.sql, 4) apply it, 5) prisma generate.
 * Always read the generated SQL before committing (renames show up as DROP + ADD = data loss).
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const name = (process.argv[2] ?? '').trim();
if (!/^[a-z0-9_]+$/.test(name)) {
  console.error('Usage: npm run db:migration -- <name_in_snake_case>');
  process.exit(1);
}

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const prisma = (args, opts = {}) =>
  execFileSync(npx, ['prisma', ...args], { encoding: 'utf8', shell: process.platform === 'win32', ...opts });

prisma(['migrate', 'deploy'], { stdio: 'inherit' });

const sql = prisma(
  ['migrate', 'diff', '--from-schema-datasource', 'prisma/schema.prisma', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'],
  { stdio: ['ignore', 'pipe', 'inherit'] },
);
if (!sql.trim() || /^-- This is an empty migration\.?\s*$/.test(sql.trim())) {
  console.log('db:migration: schema.prisma matches the database – nothing to do.');
  process.exit(0);
}

const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const dir = path.join('prisma', 'migrations', `${stamp}_${name}`);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'migration.sql'), sql);
console.log(`db:migration: wrote ${path.join(dir, 'migration.sql')}`);

prisma(['migrate', 'deploy'], { stdio: 'inherit' });
prisma(['generate'], { stdio: 'inherit' });
