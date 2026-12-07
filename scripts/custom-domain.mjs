#!/usr/bin/env node
/**
 * Connects your own domain to the store's Vercel project.
 *
 * vibe-deploy uses a verified custom domain automatically (for NEXT_PUBLIC_APP_URL and the Stripe
 * webhook) but does not add one, so this script does: it adds the domain to the project, prints
 * the DNS records to create at your registrar, and checks until Vercel sees them.
 *
 *   npm run domain:add -- shop.example.com            add a domain, print DNS, check once
 *   npm run domain:add -- example.com --www           also redirect www.example.com to it
 *   npm run domain:add -- shop.example.com --wait     keep checking (up to 30 minutes)
 *   npm run domain:add -- shop.example.com --check    only check an added domain
 *
 * Needs VERCEL_TOKEN (vercel.com/account/tokens), and VERCEL_TEAM_ID when the project belongs to
 * a team. The project is vibe.config.ts → projectName, or --project <name-or-id>.
 * When the domain is verified, run `vibe-deploy deploy` once more.
 */
import fs from 'node:fs';

const API = 'https://api.vercel.com';
const APEX_IP = '76.76.21.21';
const CNAME_TARGET = 'cname.vercel-dns.com';

function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

// --- Arguments ----------------------------------------------------------------------------------

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : undefined;
};
const positional = args.filter((arg, i) => !arg.startsWith('--') && args[i - 1] !== '--project');

const domain = positional[0]
  ?.trim()
  .toLowerCase()
  .replace(/^https?:\/\//, '')
  .replace(/\/.*$/, '');
if (!domain) {
  fail('Usage: npm run domain:add -- <domain> [--www] [--wait] [--check] [--project <name>]');
}
if (!/^(?=.{1,253}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,63}$/.test(domain)) {
  fail(`"${domain}" is not a domain name (expected something like shop.example.com)`);
}

const token = process.env.VERCEL_TOKEN;
if (!token) {
  fail('Set VERCEL_TOKEN first: create one at https://vercel.com/account/tokens');
}

function projectFromConfig() {
  try {
    const text = fs.readFileSync('vibe.config.ts', 'utf8');
    return /projectName:\s*['"]([^'"]+)['"]/.exec(text)?.[1];
  } catch {
    return undefined;
  }
}
const project = option('project') ?? projectFromConfig();
if (!project) fail('No project: pass --project <name> or set projectName in vibe.config.ts');

const team = process.env.VERCEL_TEAM_ID;
const isApex = domain.split('.').length === 2;

// --- Vercel API ---------------------------------------------------------------------------------

async function vercel(method, path, body) {
  const url = new URL(API + path);
  if (team) url.searchParams.set('teamId', team);
  const response = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}

const projectPath = `/v9/projects/${encodeURIComponent(project)}`;

async function addDomain(name, redirect) {
  const { ok, status, data } = await vercel(
    'POST',
    `/v10/projects/${encodeURIComponent(project)}/domains`,
    redirect ? { name, redirect, redirectStatusCode: 308 } : { name }
  );
  if (ok) return console.log(`✔ Added ${name}${redirect ? ` (redirects to ${redirect})` : ''}`);
  const code = data?.error?.code;
  if (status === 409 && code === 'domain_already_in_use') {
    // Already on this project is fine; on another project needs the owner to move it.
    const existing = await vercel('GET', `${projectPath}/domains/${name}`);
    if (existing.ok) return console.log(`✔ ${name} is already on this project`);
  }
  if (status === 404)
    fail(`Vercel project "${project}" not found (check --project / VERCEL_TEAM_ID)`);
  if (status === 403) fail('The token cannot manage this project (check VERCEL_TEAM_ID)');
  fail(`Could not add ${name}: ${data?.error?.message ?? `HTTP ${status}`}`);
}

function printDns(name, verification) {
  const host = name.split('.').length === 2 ? '@' : name.split('.').slice(0, -2).join('.');
  console.log(
    `\nAt your domain registrar (DNS settings for ${name.split('.').slice(-2).join('.')}):`
  );
  if (name.split('.').length === 2) {
    console.log(`  Type A      Name ${host.padEnd(16)} Value ${APEX_IP}`);
  } else {
    console.log(`  Type CNAME  Name ${host.padEnd(16)} Value ${CNAME_TARGET}`);
  }
  for (const record of verification ?? []) {
    const label = record.domain.replace(`.${name.split('.').slice(-2).join('.')}`, '');
    console.log(`  Type ${record.type.padEnd(6)} Name ${label.padEnd(16)} Value ${record.value}`);
  }
}

/** { verified, configured, verification } for one domain on the project. */
async function status(name) {
  let info = await vercel('GET', `${projectPath}/domains/${name}`);
  if (!info.ok) fail(`${name} is not on project "${project}" — run without --check first`);
  if (!info.data.verified) {
    const verify = await vercel('POST', `${projectPath}/domains/${name}/verify`);
    if (verify.ok) info = verify;
  }
  const config = await vercel('GET', `/v6/domains/${name}/config`);
  return {
    verified: Boolean(info.data.verified),
    configured: config.ok && config.data.misconfigured === false,
    verification: info.data.verification,
  };
}

// --- Run ----------------------------------------------------------------------------------------

console.log(`Project: ${project}${team ? ` (team ${team})` : ''}\nDomain:  ${domain}`);

if (!flag('check')) {
  await addDomain(domain);
  if (flag('www')) {
    if (!isApex) fail('--www is for an apex domain like example.com');
    await addDomain(`www.${domain}`, domain);
  }
}

const names = flag('www') ? [domain, `www.${domain}`] : [domain];
const deadline = Date.now() + (flag('wait') ? 30 * 60_000 : 0);
let printed = false;

for (;;) {
  const results = await Promise.all(names.map(async (name) => [name, await status(name)]));
  const pending = results.filter(([, s]) => !s.verified || !s.configured);
  if (pending.length === 0) {
    console.log(`\n✔ ${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} live on Vercel.`);
    console.log(`
Next:
  1. vibe-deploy deploy
       Re-runs the deploy so NEXT_PUBLIC_APP_URL and the Stripe webhook use https://${domain}
  2. Google sign-in (if used): add https://${domain}/api/auth/callback/google
       to the OAuth client's authorised redirect URIs.
  3. Email: verify ${domain.split('.').slice(-2).join('.')} in Resend and set RESEND_FROM_EMAIL to an address on it.
`);
    break;
  }
  if (!printed) {
    for (const [name, s] of pending) printDns(name, s.verification);
    console.log('\nDNS changes can take from a few minutes to a few hours to be seen.');
    printed = true;
  }
  if (Date.now() >= deadline) {
    console.log(
      `\n… Not verified yet. Check again later: npm run domain:add -- ${domain}${flag('www') ? ' --www' : ''} --check`
    );
    break;
  }
  await new Promise((resolve) => setTimeout(resolve, 30_000));
  process.stdout.write('.');
}
