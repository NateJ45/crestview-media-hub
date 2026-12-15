// The emails nobody presses a button for. The only scheduled road into the hub is the realtime
// Worker's cron: its RotaRoom alarm posts to `/api/pull`, and the pull leaves the email runs in
// `waitUntil`. Here that request goes through the hub's real hook and route. The hook reads the job
// catalogue first, so a place of a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md slice 6) is
// never taken for an AV job. Every module is fresh each day: a Worker just started, nothing read.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Action, Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';

const SECRET = 'test-notify-secret-not-real';
const WED = new Date('2026-12-16T15:00:00Z');
type Db = ReturnType<typeof memoryD1>;
type Mail = { to: string[]; subject: string; text: string };

// `cloudflare:workers` is the adapter's stand-in, which takes its env from here. Its `waitUntil` lets
// the work run on and forgets it, so a beat ends when the hub has gone quiet (`quiet`).
const env: Record<string, unknown> = {};
Object.assign(globalThis, { __sveltekit_cloudflare_platform: { env } });

/** The fixture church with a made-up team, Sam and Quinn on its Door on the 20th, or without. */
async function hub(withSeats: boolean): Promise<Db> {
	const { seedRota } = await import('./rota-seed.testutil');
	const { createTeam } = await import('./teams-manage');
	const { hubCatalogAction, loadCatalog } = await import('./catalog');
	const { loadTeamFeatures, loadTeamNames } = await import('./teams-db');
	const { refreshMirror } = await import('./sync');
	const { servicesInRange, withTeamSeats } = await import('./db');
	const db = memoryD1();
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people.push({
		...structuredClone(snap.people[0]),
		rota: 'Quinn',
		full: 'Quinn Example',
		email: 'quinn@example.com'
	});
	await seedRota(db, snap);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	const job = { team: 'xyz', name: 'Door', hue: 'cam', icon: 'mic', arriveMinutes: 15 };
	await hubCatalogAction(db, { action: 'addJob', by: 'Pat', ...job } as Action);
	const door = (await loadCatalog(db)).jobs.find((j) => j.name === 'Door')!.key;
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
	if (!withSeats) return db;
	for (const [n, person] of ['Sam', 'Quinn'].entries())
		db.raw
			.prepare(
				`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by) VALUES ('2026-12-20', ?, ?, ?, 'Pat')`
			)
			.run(`trad:${door}:${n + 1}`, person, WED.toISOString());
	await refreshMirror({ DB: db }, { force: true, who: 'test' });
	const rows = await withTeamSeats(db, await servicesInRange(db, '2026-12-20', '2026-12-20'));
	expect(Object.values(rows[0].teamSlots ?? {}).sort()).toEqual(['Quinn', 'Sam']);
	return db;
}

/** What RotaRoom's alarm sends (workers/realtime/src/index.ts), and everything it starts. */
async function beat(db: Db, sent: unknown[]) {
	const { handle } = await import('../../hooks.server');
	const { POST } = await import('../../routes/api/pull/+server');
	const url = 'https://hub/api/pull';
	const request = new Request(url, {
		method: 'POST',
		headers: { authorization: `Bearer ${SECRET}`, 'content-type': 'application/json' },
		body: JSON.stringify({ force: false, who: 'cron' })
	});
	const event = {
		request,
		url: new URL(url),
		route: { id: '/api/pull' },
		params: {},
		locals: {},
		cookies: { get: () => undefined, set: () => {}, delete: () => {} },
		setHeaders: () => {},
		isDataRequest: false
	};
	const res = await handle({ event, resolve: (e: never) => POST(e) } as never);
	expect(res.status).toBe(200);
	await quiet(() => `${sent.length} ${db.raw.prepare('SELECT total_changes() AS n').get()!.n}`);
}

/** Waits until nothing has been written or sent for a while. */
async function quiet(mark: () => string) {
	for (let was = '', still = 0; still < 20;) {
		await new Promise((r) => setTimeout(r, 5));
		const now = mark();
		still = now === was ? still + 1 : 0;
		was = now;
	}
}

/** The emails of Wednesday to Saturday, from a Worker started cold on each day. */
async function emails(withSeats: boolean): Promise<Mail[]> {
	const out: Mail[] = [];
	vi.stubGlobal('fetch', async (_: unknown, init?: RequestInit) => {
		if (typeof init?.body === 'string' && init.body.includes('"subject"'))
			out.push(JSON.parse(init.body) as Mail);
		return new Response('{"id":"x"}');
	});
	vi.resetModules();
	const db = await hub(withSeats);
	const on = 'WEEK SPECIAL FRIDAY ROTA COVER LEADERS DATES'.split(' ');
	Object.assign(env, Object.fromEntries(on.map((k) => [`MAIL_${k}`, 'on'])), {
		DB: db,
		MEDIA: { delete: async () => {}, put: async () => ({}), list: async () => ({ objects: [] }) },
		CREATIVE_EMAILS: 'on',
		NOTIFY_SECRET: SECRET,
		MAIL_API_KEY: 'test-key-not-real',
		MAIL_FROM: 'Crestview Media <media@example.org>',
		LINK_SECRET: 'test-link-secret-not-real',
		PUBLIC_ORIGIN: 'https://hub.example.org'
	});
	for (let d = 0; d < 4; d++) {
		vi.setSystemTime(new Date(WED.getTime() + d * 864e5));
		vi.resetModules();
		const { catalog } = await import('#lib/catalog.js');
		expect(catalog().jobs.some((j) => j.name === 'Door')).toBe(false);
		// A run sends a few at a time, so each day has a few beats.
		for (let n = 0; n < 3; n++) await beat(db, out);
		expect(catalog().jobs.some((j) => j.name === 'Door')).toBe(true);
	}
	return out.map(({ to, subject, text }) => ({ to, subject, text }));
}

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'], now: WED }));
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});
it('the realtime Worker can only reach the rota by asking the hub for a pull', () => {
	const at = (f: string) =>
		readFileSync(new URL(`../../../workers/realtime/${f}`, import.meta.url), 'utf8');
	expect(at('wrangler.jsonc')).not.toMatch(/d1_databases|queues|workflows/);
	expect(at('src/index.ts')).toContain("requestPull(false, 'cron')");
	expect(at('src/index.ts')).toContain("this.env.APP.fetch('https://hub/api/pull'");
	// And the hub itself has no cron, queue or workflow of its own.
	const own = readFileSync(new URL('../../../wrangler.jsonc', import.meta.url), 'utf8');
	expect(own).not.toMatch(/"(crons|queues|workflows)"/);
});

it('the cron’s emails are the same with an added team’s places on the rota', async () => {
	const was = await emails(false);
	expect(was.some((m) => m.to.join().startsWith('sam@'))).toBe(true);
	const now = await emails(true);
	expect(now).toEqual(was);
	expect(JSON.stringify(now)).not.toContain('Door');
	// Friday's: Sam for Camera only, and nothing to Quinn, who is on no AV or Creative job.
	const friday = now.filter((m) => m.subject.startsWith('Your jobs this Sunday'));
	expect(friday.map((m) => m.to.join())).toContain('sam@example.com');
	expect(friday.map((m) => m.to.join())).not.toContain('quinn@example.com');
}, 120_000);
