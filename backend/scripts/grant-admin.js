#!/usr/bin/env node
/**
 * Grants (or with --revoke removes) the ADMIN role for an existing account.
 * Usage (from backend/): npm run admin:grant -- you@example.com [--revoke]
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');

async function main() {
  const email = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const revoke = process.argv.includes('--revoke');
  if (!email) {
    console.error('Usage: npm run admin:grant -- <email> [--revoke]');
    process.exit(1);
  }
  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      console.error(`No user with email ${email}. Register in the app first.`);
      process.exit(1);
    }
    await prisma.user.update({ where: { id: user.id }, data: { role: revoke ? 'USER' : 'ADMIN' } });
    console.log(`${user.username} (${user.email}) is now ${revoke ? 'USER' : 'ADMIN'}`);
  } finally {
    await prisma.$disconnect();
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
