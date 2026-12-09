// Local dev only: a signed-in session for a fixture volunteer, for tests and screenshots
// without email. Writes to the LOCAL D1 (wrangler --local) and never anything else; there
// is no flag for remote, and it refuses to run without ROTA_SEED=fixture in .dev.vars.
//
//   node scripts/dev-session.mjs [email] [--url http://localhost:4173]
//
// 1. applies the migrations to the local D1,
// 2. with --url (a running `npm run preview` or `npm run dev`), fills the local D1 from
//    fixtures/snapshot.json through /api/pull (fixture mode: ROTA_SEED=fixture seeds an empty mirror),
// 3. adds a user and a 7-day session for the email (default sam@example.com, a fixture
//    placeholder) and prints the session cookie to set in the browser.
import { execFileSync } from 'node:child_process';
import { randomBytes, webcrypto } from 'node:crypto';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const urlAt = args.indexOf('--url');
const url = urlAt >= 0 ? args[urlAt + 1] : null;
const email = (
	args.find((a, i) => !a.startsWith('--') && (urlAt < 0 || i !== urlAt + 1)) ?? 'sam@example.com'
)
	.trim()
	.toLowerCase();

const vars = Object.fromEntries(
	readFileSync('.dev.vars', 'utf8')
		.split(/\r?\n/)
		.filter((l) => /^\w+=/.test(l))
		.map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).replace(/^"|"$/g, '')])
);
if (vars.ROTA_SEED !== 'fixture')
	throw new Error('.dev.vars needs ROTA_SEED=fixture: this script is for fixture mode only.');
if (!vars.BETTER_AUTH_SECRET) throw new Error('.dev.vars needs BETTER_AUTH_SECRET.');
if (url && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(url.replace(/\/$/, ''))) {
	throw new Error('--url must be a local http://localhost address.');
}

const wrangler = (...a) =>
	execFileSync('npx', ['wrangler', ...a], {
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});

wrangler('d1', 'migrations', 'apply', 'crestview-media-hub', '--local');

if (url) {
	const res = await fetch(`${url.replace(/\/$/, '')}/api/pull`, {
		method: 'POST',
		// SvelteKit refuses untyped cross-site POSTs, so say it is JSON.
		headers: { authorization: `Bearer ${vars.NOTIFY_SECRET}`, 'content-type': 'application/json' }
	});
	console.log('fixture sync:', res.status, await res.text());
}

const now = new Date();
const iso = (d) => d.toISOString();
const userId = `dev-${randomBytes(8).toString('hex')}`;
const token = randomBytes(24).toString('base64url');
const q = (s) => `'${String(s).replaceAll("'", "''")}'`;
const sql = `
INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
  VALUES (${q(userId)}, ${q(email.split('@')[0])}, ${q(email)}, 1, ${q(iso(now))}, ${q(iso(now))})
  ON CONFLICT (email) DO NOTHING;
INSERT INTO "session" (id, expiresAt, token, createdAt, updatedAt, ipAddress, userAgent, userId)
  SELECT ${q(`dev-${randomBytes(8).toString('hex')}`)}, ${q(iso(new Date(now.getTime() + 7 * 86_400_000)))},
         ${q(token)}, ${q(iso(now))}, ${q(iso(now))}, '127.0.0.1', 'dev-session.mjs', id
  FROM "user" WHERE email = ${q(email)};
`;
const file = join(tmpdir(), `cv-dev-session-${process.pid}.sql`);
writeFileSync(file, sql);
try {
	wrangler('d1', 'execute', 'crestview-media-hub', '--local', `--file=${file}`);
} finally {
	rmSync(file, { force: true });
}

// Better Auth's cookie: encodeURIComponent(token + "." + base64(HMAC-SHA256(secret, token))).
const key = await webcrypto.subtle.importKey(
	'raw',
	new TextEncoder().encode(vars.BETTER_AUTH_SECRET),
	{ name: 'HMAC', hash: 'SHA-256' },
	false,
	['sign']
);
const sig = Buffer.from(
	await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(token))
).toString('base64');
const value = encodeURIComponent(`${token}.${sig}`);

console.log(`\nSigned in locally as ${email}. In the browser on the local site, run:\n`);
console.log(`document.cookie = "better-auth.session_token=${value}; path=/; max-age=604800"`);
console.log(`\nOr for curl / Playwright: Cookie: better-auth.session_token=${value}`);
