/**
 * npm run env:check — which environment variables are missing or wrong (values are never printed).
 *
 *   npm run env:check                         .env.local, checked as development
 *   npm run env:check -- --production         .env.local, checked as production
 *   npm run env:check -- --file .env.production.local --production
 *
 * Exits with 1 when something would break the store.
 */
import fs from 'node:fs';

import { checkEnv, formatEnvReport } from '../app/lib/env-check';

const args = process.argv.slice(2);
const fileIndex = args.indexOf('--file');
const file = fileIndex === -1 ? '.env.local' : args[fileIndex + 1];
if (!file) {
  console.error('--file needs a path');
  process.exit(2);
}

const env: Record<string, string | undefined> = { ...process.env };
if (fs.existsSync(file)) {
  Object.assign(env, Object.fromEntries(Object.entries(parseEnv(fs.readFileSync(file, 'utf8')))));
} else if (fileIndex !== -1) {
  console.error(`No such file: ${file}`);
  process.exit(2);
}

const report = checkEnv(env, { production: args.includes('--production') || undefined });
console.log(formatEnvReport(report));
process.exit(report.errors.length ? 1 : 0);

/** KEY=value lines; # comments; optional quotes. */
function parseEnv(text: string) {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
    if (!match) continue;
    let value = match[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    else value = value.replace(/\s+#.*$/, '');
    out[match[1]] = value;
  }
  return out;
}
