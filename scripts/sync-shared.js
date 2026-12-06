#!/usr/bin/env node
/**
 * Copies shared/src/*.ts into <project>/src/shared (cross-platform: Linux, macOS, Windows).
 * Usage (from backend/ or mobile/): node ../scripts/sync-shared.js
 * The target folder is generated – never edit it by hand.
 */
const fs = require('fs');
const path = require('path');

const source = path.resolve(__dirname, '..', 'shared', 'src');
const target = path.resolve(process.cwd(), 'src', 'shared');

fs.rmSync(target, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

const files = fs.readdirSync(source).filter((f) => f.endsWith('.ts'));
for (const file of files) {
  fs.copyFileSync(path.join(source, file), path.join(target, file));
}
console.log(`sync-shared: ${files.length} file(s) -> ${path.relative(process.cwd(), target)}`);
