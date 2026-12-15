// Install and service worker checks against a running LOCAL build (`npm run preview`, fixture
// mode: the service worker only exists in a built app). docs/REFERENCE.md "Install and push".
//
//   node scripts/pwa-check.mjs --url http://127.0.0.1:4173 --first <cookie> --second <cookie>
//
// (two session cookies of two different fixture people, as `npm run dev:session` prints).
// It signs the first one out, so make a fresh cookie for the next run. It checks that
//   1. the browser finds nothing against installing the app, and the manifest and icons load,
//   2. only the short list of pages is kept for no signal, and the offline page works,
//   3. after a sign out, and again after a silent change of session, nothing of the first
//      person is shown to the second with the network off.
// Playwright is not a dependency of the app: the project's copy, else the global one.
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// PW_TRACE_DIR=<folder>: keep a Playwright trace per browser context there (CI uploads it on failure).
const traceDir = process.env.PW_TRACE_DIR;

function playwright() {
	try {
		return createRequire(import.meta.url)('playwright');
	} catch {
		const root = execSync('npm root -g', { encoding: 'utf8' }).trim();
		return createRequire(join(root, 'x.js'))('playwright');
	}
}

const arg = (name) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const base = (arg('url') ?? '').replace(/\/$/, '');
const first = arg('first');
const second = arg('second');
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base) || !first || !second) {
	console.error(
		'usage: node scripts/pwa-check.mjs --url http://127.0.0.1:PORT --first C --second C'
	);
	process.exit(64);
}

let failures = 0;
const check = (ok, words) => {
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${words}`);
	if (!ok) failures++;
};

const dir = mkdtempSync(join(tmpdir(), 'cv-pwa-'));
// A normal (not private) profile: a private one can never install anything.
const context = await playwright().chromium.launchPersistentContext(dir, {
	viewport: { width: 390, height: 800 }
});
if (traceDir) await context.tracing.start({ screenshots: true, snapshots: true });
const page = context.pages()[0] ?? (await context.newPage());
const signIn = (value) =>
	context.addCookies([{ name: 'better-auth.session_token', value, url: base }]);

/** Every kept response: cache name, path, whose it is and its text. */
const kept = () =>
	page.evaluate(async () => {
		const out = [];
		for (const name of await caches.keys()) {
			const cache = await caches.open(name);
			for (const req of await cache.keys()) {
				const path = new URL(req.url).pathname;
				if (path.startsWith('/_app/')) continue;
				const res = await cache.match(req);
				out.push({
					name,
					path,
					who: res.headers.get('x-cv-who'),
					text: path.endsWith('.png') ? '' : await res.text()
				});
			}
		}
		return out;
	});
const pages = async () => (await kept()).filter((k) => k.name.startsWith('cv-team-pages'));
const heading = async (path) => {
	await page.goto(base + path, { waitUntil: 'domcontentloaded' });
	return (await page.locator('h1').first().innerText()).trim();
};

try {
	// ---------- install ----------
	await signIn(first);
	await page.goto(`${base}/my`);
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload({ waitUntil: 'networkidle' });
	check(
		await page.evaluate(() => !!navigator.serviceWorker.controller),
		'a service worker controls the signed-in page'
	);
	const cdp = await context.newCDPSession(page);
	const app = await cdp.send('Page.getAppManifest');
	check(app.errors.length === 0, `the manifest parses (${app.errors.length} errors)`);
	const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
	check(
		installabilityErrors.length === 0,
		`nothing stops installing (${installabilityErrors.map((e) => e.errorId).join(', ') || 'none'})`
	);
	const manifest = await page.evaluate(async () => (await fetch('/manifest.webmanifest')).json());
	for (const url of [...manifest.icons.map((i) => i.src), '/apple-touch-icon.png']) {
		const res = await page.request.get(base + url);
		check(res.ok() && res.headers()['content-type'] === 'image/png', `icon loads: ${url}`);
	}
	for (const s of manifest.shortcuts) {
		const res = await page.request.get(base + s.url);
		check(res.ok(), `shortcut opens: ${s.name}`);
	}

	// ---------- what is kept ----------
	const firstName = (await heading('/my')).split(', ').pop();
	for (const p of [
		'/my/checklist',
		'/my/this-sunday',
		'/my/settings',
		'/my/team',
		'/my/team/people'
	]) {
		await page.goto(base + p, { waitUntil: 'networkidle' });
	}
	const paths = (await pages()).map((k) => k.path);
	check(
		paths.includes('/my') && paths.includes('/my/checklist'),
		'My Sundays and the checklist are kept'
	);
	check(
		!paths.some((p) => /^\/(my\/(settings|team|details|for-you|calendar)|admin)/.test(p)),
		`settings, the directory and the rest are not kept (kept: ${paths.join(' ')})`
	);
	const marks = new Set((await pages()).filter((k) => k.path !== '/__sw/owner').map((k) => k.who));
	check(marks.size === 1, 'every kept page belongs to one person');
	const firstMark = [...marks][0];

	await context.setOffline(true);
	check((await heading('/my')).includes(firstName), 'with no signal My Sundays still opens');
	check(
		(await heading('/my/settings')) === 'No signal',
		'with no signal settings shows the offline page'
	);
	await context.setOffline(false);

	// ---------- sign out, then someone else ----------
	await page.goto(`${base}/sign-out`);
	await page
		.getByRole('button', { name: /sign out/i })
		.first()
		.click();
	await page.waitForURL(/done/);
	check((await pages()).length === 0, 'signing out empties the kept pages');

	const nothingOfFirst = async (when) => {
		const all = await pages();
		check(
			all.every((k) => k.who !== firstMark && k.text !== firstMark),
			`${when}: no page of the first person is kept`
		);
		await context.setOffline(true);
		check(!(await heading('/my')).includes(firstName), `${when}: offline My Sundays is not theirs`);
		const h = await heading('/my/this-sunday');
		check(h === 'No signal', `${when}: a page only the first person opened shows the offline page`);
		await context.setOffline(false);
	};

	await context.clearCookies();
	await signIn(second);
	const secondName = (await heading('/my')).split(', ').pop();
	check(secondName !== firstName, 'the second person is someone else');
	await page.waitForLoadState('networkidle');
	await nothingOfFirst('after signing out');

	// ---------- the next Sunday, no signal (a leader's phone keeps it unopened) ----------
	await page.goto(`${base}/my`, { waitUntil: 'load' });
	let keptNext = false;
	for (let i = 0; i < 30 && !keptNext; i++) {
		keptNext = (await pages()).some((k) => k.path === '/my/next-sunday');
		if (!keptNext) await page.waitForTimeout(500);
	}
	check(keptNext, "a leader's phone keeps the next Sunday without opening it");
	await context.setOffline(true);
	check(
		(await heading('/my/next-sunday')) === 'Next Sunday',
		'with no signal the next Sunday opens'
	);
	await page
		.getByText(/Saved copy from/)
		.waitFor({ timeout: 10000 })
		.catch(() => {});
	check(await page.getByText(/Saved copy from/).isVisible(), 'and it says it is a saved copy');
	if (process.env.PW_SHOT) await page.screenshot({ path: process.env.PW_SHOT, fullPage: true });
	await context.setOffline(false);

	// A silent change of session (no sign-out page): the pages themselves give it away.
	await page.goto(`${base}/my/this-sunday`, { waitUntil: 'networkidle' });
	const secondMarks = (await pages()).map((k) => k.who).filter(Boolean);
	check(
		secondMarks.length > 0 && !secondMarks.includes(firstMark),
		'kept pages are now the second person’s'
	);
	await context.clearCookies();
	await page.goto(`${base}/my/settings`, { waitUntil: 'networkidle' });
	check((await pages()).length === 0, 'a request with the session gone empties the kept pages');
} finally {
	if (traceDir) await context.tracing.stop({ path: join(traceDir, 'pwa-check.zip') });
	await context.close();
	rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
console.log(failures ? `${failures} failed` : 'all passed');
process.exit(failures ? 1 : 0);
