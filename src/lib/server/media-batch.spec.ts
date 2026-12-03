// Bulk archive and "Set release and approver" over the real migrations (node:sqlite).
// Placeholder names and tiny generated PNG headers only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import {
	archiveManyMedia,
	createMedia,
	getMedia,
	inUploadBatch,
	isPublicReady,
	listMediaRevisions,
	releaseManyWords,
	setReleaseMany,
	unarchiveManyMedia
} from './media';
import { linkPerson, markMinor } from './minors';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket } = {
	DB: null as never,
	MEDIA: null as never
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const mediaPage = await import('../../routes/(admin)/admin/media/+page.server.js');

const NOW = new Date('2026-11-29T15:00:00Z');
const TODAY = '2026-11-29';

function png(): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, 1200);
	v.setUint32(20, 800);
	return b;
}
function memoryR2() {
	const store = new Map<string, unknown>();
	return {
		async put(k: string, b: unknown) {
			store.set(k, b);
			return {};
		},
		async get(k: string) {
			return store.get(k) ?? null;
		}
	} as unknown as R2Bucket;
}

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = env.DB = memoryD1();
	env.MEDIA = memoryR2();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

/** A bulk-style draft by `by` at `at` (blank description unless given). */
async function draft(alt = 'A placeholder picture', by = 'Sam', at = NOW) {
	const r = await createMedia(
		db,
		env.MEDIA,
		{
			name: 'placeholder.png',
			files: [{ width: 1200, bytes: png(), mime: 'image/png' }],
			fields: { alt },
			draft: true
		},
		by,
		at
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
}

describe('archiveManyMedia', () => {
	it('archives each through the single archive and keeps release and approver', async () => {
		const a = await draft();
		await setReleaseMany(db, [a.id], 'Pat', 'Sam', { today: TODAY, now: NOW });
		const b = await draft();
		const r = await archiveManyMedia(db, [a.id, b.id], 'Sam');
		expect(r.archived.sort()).toEqual([a.id, b.id].sort());
		const kept = (await getMedia(db, a.id))!;
		expect(kept.status).toBe('archived');
		expect([kept.releaseOnFile, kept.releaseBy]).toEqual([true, 'Pat']);
		expect((await listMediaRevisions(db, a.id))[0]).toMatchObject({
			action: 'archive',
			editedBy: 'Sam'
		});
	});
	it('undo brings back only what was archived, as unarchive revisions', async () => {
		const a = await draft();
		await archiveManyMedia(db, [a.id], 'Sam');
		expect(await unarchiveManyMedia(db, [a.id, 'nope'], 'Sam')).toEqual([a.id]);
		expect((await getMedia(db, a.id))!.status).toBe('active');
		expect((await listMediaRevisions(db, a.id))[0].action).toBe('unarchive');
	});
});

describe('setReleaseMany', () => {
	it('sets release and approver per picture, each with its own who and when', async () => {
		const a = await draft();
		const b = await draft();
		const r = await setReleaseMany(db, [a.id, b.id], ' Pat ', 'Sam', { today: TODAY, now: NOW });
		expect(r).toMatchObject({ ok: true, set: 2, held: 0 });
		for (const id of [a.id, b.id]) {
			const m = (await getMedia(db, id))!;
			expect([m.releaseOnFile, m.releaseBy, m.releaseAt, m.updatedBy]).toEqual([
				true,
				'Pat',
				NOW.toISOString(),
				'Sam'
			]);
			expect(isPublicReady(m)).toBe(true);
			expect((await listMediaRevisions(db, id))[0]).toMatchObject({
				action: 'save',
				editedBy: 'Sam'
			});
		}
	});

	it('leaves a held picture held, untouched, and says only the count', async () => {
		await markMinor(db, 'Jordan', '2027-03', 'Pat', NOW);
		const held = await draft();
		const free = await draft();
		await linkPerson(db, held.id, 'Jordan', 'Pat', NOW);
		const before = (await getMedia(db, held.id))!;
		const r = await setReleaseMany(db, [held.id, free.id], 'Pat', 'Sam', {
			today: TODAY,
			now: NOW
		});
		expect(r).toMatchObject({ ok: true, set: 1, held: 1 });
		if (r.ok) {
			expect(releaseManyWords(r)).toBe('1 set, 1 held back');
			expect(releaseManyWords(r)).not.toContain('Jordan');
		}
		const after = (await getMedia(db, held.id))!;
		expect(after.releaseOnFile).toBe(false);
		expect(after.held).toBe(true);
		expect(after.updatedAt).toBe(before.updatedAt);
		expect(isPublicReady(after)).toBe(false);
	});

	it('refuses everything when one picture is outside the batch', async () => {
		const mine = await draft();
		const theirs = await draft('Other', 'Pat');
		const old = await draft('Old', 'Sam', new Date('2026-11-20T15:00:00Z'));
		for (const out of [theirs, old]) {
			const r = await setReleaseMany(db, [mine.id, out.id], 'Pat', 'Sam', {
				today: TODAY,
				now: NOW
			});
			expect(r).toEqual({ ok: false, problem: 'outside-batch' });
		}
		expect((await getMedia(db, mine.id))!.releaseOnFile).toBe(false);
		expect(inUploadBatch(mine, 'Sam', TODAY)).toBe(true);
		expect(inUploadBatch(theirs, 'Sam', TODAY)).toBe(false);
	});

	it('needs an approver, skips undescribed and already released pictures', async () => {
		const blank = await draft('');
		const done = await draft();
		await setReleaseMany(db, [done.id], 'Pat', 'Sam', { today: TODAY, now: NOW });
		expect(await setReleaseMany(db, [blank.id], '  ', 'Sam', { today: TODAY })).toEqual({
			ok: false,
			problem: 'release-who'
		});
		const r = await setReleaseMany(db, [blank.id, done.id], 'Jo', 'Sam', {
			today: TODAY,
			now: NOW
		});
		expect(r).toMatchObject({ ok: true, set: 0, needsAlt: 1, already: 1 });
		expect((await getMedia(db, done.id))!.releaseBy).toBe('Pat');
	});
});

describe('the bulk actions', () => {
	const locals = (roles: AnyRole[]): App.Locals => ({
		user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
		rota: 'Sam',
		role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
		roles,
		shared: false,
		onRota: true
	});
	const form = (ids: string[], extra: Record<string, string> = {}) => {
		const f = new FormData();
		for (const id of ids) f.append('id', id);
		for (const [k, v] of Object.entries(extra)) f.set(k, v);
		return new Request('https://hub.example/x', { method: 'POST', body: f });
	};
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const call = (fn: any, who: App.Locals, request: Request) =>
		fn({ url: new URL('https://hub.example/admin/media'), locals: who, request });

	it('are refused without the media capability', async () => {
		const m = await draft();
		for (const action of ['archiveMany', 'unarchiveMany', 'setRelease'] as const) {
			try {
				await call(
					mediaPage.actions[action],
					locals(['volunteer']),
					form([m.id], { releaseBy: 'Pat' })
				);
				expect.unreachable();
			} catch (e) {
				expect(isRedirect(e) || (isHttpError(e) && e.status === 403)).toBe(true);
			}
		}
		expect((await getMedia(db, m.id))!.status).toBe('active');
	});

	it('archive, undo and set release for a leader, the person coming from locals', async () => {
		const m = await draft();
		const who = locals(['volunteer', 'coordinator']);
		const set = await call(mediaPage.actions.setRelease, who, form([m.id], { releaseBy: 'Pat' }));
		expect(set).toMatchObject({ set: 1, held: 0 });
		const gone = await call(mediaPage.actions.archiveMany, who, form([m.id]));
		expect(gone.archived).toEqual([m.id]);
		const back = await call(mediaPage.actions.unarchiveMany, who, form([m.id]));
		expect(back.restored).toEqual([m.id]);
		expect((await getMedia(db, m.id))!.updatedBy).toBe('Sam');
	});
});
