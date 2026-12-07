import fs from 'node:fs';

// CLI tools (db scripts, drizzle-kit, tests) read .env.local; Next.js loads it itself.
// Variables already set in the shell take precedence.
if (fs.existsSync('.env.local')) process.loadEnvFile('.env.local');
