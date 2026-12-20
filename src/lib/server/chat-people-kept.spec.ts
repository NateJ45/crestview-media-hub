// The list of people chat draws is kept in the Worker until something it is built from changes
// (chat-people.ts, timing.ts `keptWhile`). These hold the two promises that makes: what one person
// changes is in the next person's answer, whichever Worker they reach, and nothing the list reads
// is missing from its list of tables. Placeholder names (the fixture rota) only.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { fakeJpeg, fakeWebp, memoryBucket } from './avatar.testutil';
import { CHAT_PEOPLE_TABLES, chatPeople } from './chat-people';
import { memoryD1 } from './d1-sqlite.testutil';
import { listTraining, upsertSnapshot } from './db';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';
import { FACE_TABLES, loadFaces, savePhoto, setHidden } from './profiles';
import { grantRole, revokeGrant } from './role-grants';
import { instrumentD1, keptWhile, withTiming, type RequestTiming } from './timing';

const SALT = 'test-salt-for-chat-people';
const team = { roles: ['volunteer', 'av:member'] as const };

/** Two Workers over one database, as shared-cache.spec.ts: each binding has a memory of its own. */
class Binding {
	sql: string[] = [];
	constructor(private inner: ReturnType<typeof memoryD1>) {}
	prepare(sql: string) {
		this.sql.push(sql);
		return this.inner.prepare(sql);
	}
	batch(s: D1PreparedStatement[]) {
		return this.inner.batch(s);
	}
}

let a: D1Database;
let b: D1Database;
const req = <T>(fn: () => Promise<T>): Promise<{ out: T; t: RequestTiming }> =>
	withTiming(async (t) => ({ out: await fn(), t }));
const pat = async (db: D1Database) => (await req(() => chatPeople(db, team, SALT))).out.get('Pat');

beforeEach(async () => {
	const inner = memoryD1();
	a = new Binding(inner) as unknown as D1Database;
	b = new Binding(inner) as unknown as D1Database;
	instrumentD1(a);
	await upsertSnapshot(a, structuredClone(fixture) as Snapshot);
	await saveHubSettings(a, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
});

describe('the kept list of chat people', () => {
	it('is built once, then costs a few reads', async () => {
		const first = await req(() => chatPeople(a, team, SALT));
		const again = await req(() => chatPeople(a, team, SALT));
		expect(again.out.size).toBe(first.out.size);
		expect(first.t.queries).toBeGreaterThan(again.t.queries);
		expect(again.t.queries).toBeLessThanOrEqual(3);
	});

	it('shows a picture, and a leader hiding it, to the next person in every Worker', async () => {
		await pat(a);
		await pat(b);
		const { bucket } = memoryBucket();
		const saved = await req(() =>
			savePhoto(a, bucket, 'Pat', {
				big: { mime: 'image/webp', bytes: fakeWebp(256) },
				small: { mime: 'image/jpeg', bytes: fakeJpeg(96) }
			})
		);
		expect(saved.out.ok).toBe(true);
		expect((await pat(a))?.face?.kind).toBe('photo');
		expect((await pat(b))?.face?.kind).toBe('photo');
		await req(() => setHidden(a, 'Jordan', 'Pat', 'picture', true));
		expect((await pat(a))?.face ?? null).toBeNull();
		expect((await pat(b))?.face ?? null).toBeNull();
	});

	it('drops a young person in every Worker the moment they are marked', async () => {
		expect(await pat(b)).toBeDefined();
		const marked = await req(() => markMinor(a, 'Pat', '2030-01', 'Jordan'));
		expect(marked.out.ok).toBe(true);
		expect(await pat(b)).toBeUndefined();
	});

	it('follows a role given and taken back, in every Worker', async () => {
		const leads = async () => (await pat(b))?.leads.includes('creative');
		expect(await leads()).toBe(false);
		const given = await req(() =>
			grantRole(a, { subject: 'Pat', kind: 'rota', role: 'creativeLead' }, 'Jordan')
		);
		expect(await leads()).toBe(true);
		if (given.out.ok)
			await req(() => revokeGrant(a, (given.out as { grant: { id: number } }).grant.id, 'Jordan'));
		expect(await leads()).toBe(false);
	});

	it('gives each viewer only their own share of the kept list', async () => {
		await req(() => chatPeople(a, team, SALT));
		const guest = await req(() => chatPeople(a, { roles: ['guest'] }, SALT));
		expect(guest.out.get('Pat')?.card).toBeNull();
		expect(guest.out.get('Pat')?.face).toBeNull();
	});

	it.each([
		['the people list', CHAT_PEOPLE_TABLES, () => chatPeople(a, team, SALT)],
		['the faces', FACE_TABLES, () => loadFaces(a)]
	])('names every table it reads: %s', async (_, tables, load) => {
		const seen = a as unknown as Binding;
		seen.sql = [];
		await req<unknown>(load);
		const read = new Set(
			seen.sql.flatMap((q) =>
				[...q.matchAll(/\b(?:FROM|JOIN)\s+["`]?(\w+)/gi)].map((m) => m[1].toLowerCase())
			)
		);
		// Read afresh on every request, so they are not part of the kept copy.
		for (const t of ['data_version', 'chat_prefs', 'json_each']) read.delete(t);
		expect(read.size).toBeGreaterThan(1);
		expect([...read].filter((t) => !(tables as readonly string[]).includes(t))).toEqual([]);
	});

	it('refuses a table that has no counter, and never keeps a failed build', async () => {
		await expect(req(() => keptWhile(a, 'k', ['audit'], async () => 1))).rejects.toThrow('audit');
		await expect(
			req(() => keptWhile(a, 'k', ['meta'], () => Promise.reject(new Error('no'))))
		).rejects.toThrow('no');
		expect((await req(() => keptWhile(a, 'k', ['meta'], async () => 2))).out).toBe(2);
	});
});

describe('a batch of plain reads', () => {
	it('leaves what the request already read in place', async () => {
		const { t } = await req(async () => {
			const one = () => a.prepare(`SELECT key FROM meta`).all();
			await one();
			await a.batch([a.prepare(`SELECT name FROM training`)]);
			await one();
		});
		expect(t.shared).toBe(1);
	});

	it('is not how the training list is read: the second request has it in memory', async () => {
		await req(() => listTraining(a));
		const { t } = await req(() => listTraining(a));
		expect(t.cached).toBe(2);
		expect(t.queries).toBe(1);
	});
});
