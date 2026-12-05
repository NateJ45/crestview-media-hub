// The social desk over the real migrations (node:sqlite): who may do what (403s), the
// safe-to-post refusal (release, approver, the under-18 hold for social), carry-over, and
// that a volunteer sees first names only. Placeholder names and pictures throughout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createMedia, saveMedia } from './media';
import { linkPerson, markMinor, saveConsent } from './minors';
import {
	addPost,
	carryPost,
	getPost,
	listWeek,
	movePost,
	safetyOf,
	savePost,
	setMaker
} from './social';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	MEDIA: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const boardPage = await import('../../routes/(team)/my/social/+page.server.js');
const postPage = await import('../../routes/(team)/my/social/[id]/+page.server.js');

const NOW = new Date('2026-12-02T12:00:00Z');
const WEEK = '2026-11-30';

function memoryR2() {
	const store = new Map<string, unknown>();
	return {
		async put(key: string, bytes: unknown) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			return store.get(key) ?? null;
		},
		async delete(keys: string | string[]) {
			for (const k of [keys].flat()) store.delete(k);
		}
	} as unknown as R2Bucket;
}

function png(): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, 1200);
	v.setUint32(20, 800);
	return b;
}
const picture = async (fields: Record<string, unknown> = {}) => {
	const r = await createMedia(
		db,
		env.MEDIA,
		{
			name: 'placeholder.png',
			files: [{ width: 1200, bytes: png(), mime: 'image/png' }],
			fields: { alt: 'A placeholder picture', releaseOnFile: true, releaseBy: 'Pat', ...fields }
		},
		'Pat',
		NOW
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
};

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = env.DB = memoryD1();
	env.MEDIA = memoryR2();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

const idea = async (title = 'Sermon clip', by = 'Sam Placeholder') => {
	const r = await addPost(db, WEEK, { title, format: 'clip', day: '2026-12-03' }, by, NOW);
	if (!r.ok) throw new Error(r.problem);
	return r.post;
};

describe('safe to post', () => {
	it('lets a card with cleared pictures (or none) reach Ready', async () => {
		const m = await picture();
		const p = await idea();
		await savePost(db, p.id, { ...p, media: [m.id] }, 'Sam', p.updatedAt, NOW);
		expect(await movePost(db, p.id, 'making', 'Sam', false)).toMatchObject({ ok: true });
		expect(await movePost(db, p.id, 'ready', 'Sam', false)).toMatchObject({ ok: true });
	});

	it('refuses Ready while a release is missing, then while the approver is missing', async () => {
		const m = await picture({ releaseOnFile: false });
		const p = await idea();
		await savePost(db, p.id, { ...p, media: [m.id] }, 'Sam', p.updatedAt, NOW);
		await movePost(db, p.id, 'making', 'Sam', false);
		const r = await movePost(db, p.id, 'ready', 'Sam', true);
		expect(r).toMatchObject({ ok: false, problem: 'not-safe' });
		expect(!r.ok && r.safety).toEqual([
			{ id: m.id, reason: 'release', words: 'has no photo release ticked yet.' }
		]);
		// The library never saves a release without who approved it; an older row might lack one.
		await db
			.prepare(`UPDATE media SET release_on_file = 1, release_by = '' WHERE id = ?`)
			.bind(m.id)
			.run();
		expect((await safetyOf(db, [m.id]))[0].reason).toBe('approver');
		await saveMedia(db, m.id, { releaseOnFile: true, releaseBy: 'Pat' }, 'Pat');
		expect(await safetyOf(db, [m.id])).toEqual([]);
		expect((await getPost(db, p.id))!.state).toBe('making');
	});

	it('holds a picture with an under-18 in it until their SOCIAL consent, and says nobody', async () => {
		const m = await picture();
		await markMinor(db, 'Jordan', '2027-03', 'Pat', NOW);
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		const words = { team: '', website: '', social: '', sharing: '' };
		// Website consent alone is not enough for social.
		await saveConsent(db, 'Jordan', { ...words, website: 'yes' }, 'Pat', NOW);
		const held = await safetyOf(db, [m.id]);
		expect(held).toEqual([
			{
				id: m.id,
				reason: 'hold',
				words: 'is on hold until a leader checks the people in it.'
			}
		]);
		expect(JSON.stringify(held)).not.toContain('Jordan');
		await saveConsent(db, 'Jordan', { ...words, website: 'yes', social: 'yes' }, 'Pat', NOW);
		expect(await safetyOf(db, [m.id])).toEqual([]);
	});

	it('drops a Ready card back to Being made when an uncleared picture is added', async () => {
		const p = await idea();
		await movePost(db, p.id, 'making', 'Sam', false);
		await movePost(db, p.id, 'ready', 'Sam', false);
		const m = await picture({ releaseOnFile: false });
		const ready = (await getPost(db, p.id))!;
		const r = await savePost(db, p.id, { ...ready, media: [m.id] }, 'Sam', ready.updatedAt);
		expect(r.ok && r.post.state).toBe('making');
	});

	it('never adds an uncleared picture to a Posted card', async () => {
		const p = await idea();
		await movePost(db, p.id, 'making', 'Pat', true);
		await movePost(db, p.id, 'ready', 'Pat', true);
		await movePost(db, p.id, 'posted', 'Pat', true);
		const m = await picture({ releaseOnFile: false });
		const posted = (await getPost(db, p.id))!;
		const r = await savePost(db, p.id, { ...posted, media: [m.id] }, 'Sam', posted.updatedAt);
		expect(r).toEqual({ ok: false, problem: 'posted-media' });
		expect((await getPost(db, p.id))!.media).toEqual([]);
		// Words alone still save on a Posted card.
		const words = await savePost(db, p.id, { ...posted, caption: 'Up' }, 'Sam', posted.updatedAt);
		expect(words.ok && words.post.state).toBe('posted');
	});
});

describe('the board', () => {
	it('carries an unposted card to next week and keeps a posted one where it is', async () => {
		const p = await idea();
		const r = await carryPost(db, p.id, 'Pat', NOW);
		expect(r.ok && r.post).toMatchObject({
			week: '2026-12-07',
			day: '2026-12-10',
			carriedFrom: WEEK
		});
		expect(await listWeek(db, WEEK)).toEqual([]);
		const q = await idea('Photo dump');
		await movePost(db, q.id, 'making', 'Pat', true);
		await movePost(db, q.id, 'ready', 'Pat', true);
		await movePost(db, q.id, 'posted', 'Pat', true);
		expect((await carryPost(db, q.id, 'Pat', NOW)).ok).toBe(false);
	});

	it('takes a card for the person pressing it only, once', async () => {
		const p = await idea();
		expect(await setMaker(db, p.id, 'Sam Placeholder', true)).toBe(true);
		expect(await setMaker(db, p.id, 'Pat', true)).toBe(false);
		expect(await setMaker(db, p.id, 'Pat', false)).toBe(false);
		expect((await getPost(db, p.id))!).toMatchObject({ maker: 'Sam Placeholder', state: 'making' });
	});

	it('refuses a stale save', async () => {
		const p = await idea();
		await savePost(db, p.id, { ...p, caption: 'One' }, 'Sam', p.updatedAt, new Date(+NOW + 1000));
		const r = await savePost(db, p.id, { ...p, caption: 'Two' }, 'Pat', p.updatedAt);
		expect(r).toEqual({ ok: false, problem: 'stale' });
	});
});

// ---------- routes: capabilities, 403s, first names ----------

const locals = (roles: AnyRole[], rota = 'Sam Placeholder'): App.Locals => ({
	user: { id: 'u1', email: 'sam@example.com', name: rota },
	rota,
	role: roles[0] as App.Locals['role'],
	roles,
	shared: false,
	onRota: roles[0] === 'volunteer'
});
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/my/social', { method: 'POST', body: f });
};
const url = new URL('https://hub.example/my/social');
async function status(run: () => unknown): Promise<number | 'ok'> {
	try {
		await run();
		return 'ok';
	} catch (e) {
		if (isHttpError(e)) return e.status;
		if (isRedirect(e)) return e.status;
		throw e;
	}
}
// A hand-made event: only the fields these loads and actions read.
const ev = (o: Record<string, unknown>) => o as never;

describe('who may do what', () => {
	it('lets church staff, the worship team and an AV-only volunteer nowhere near the board (403)', async () => {
		for (const roles of [
			['guest', 'viewer'],
			['volunteer'],
			['volunteer', 'av:member'],
			['guest', 'worship'],
			['guest', 'editor']
		] as AnyRole[][]) {
			expect(
				await status(() => boardPage.load(ev({ locals: locals(roles), url, depends() {} })))
			).toBe(403);
			expect(
				await status(() =>
					boardPage.actions.add(
						ev({ locals: locals(roles), url, request: form({ title: 'x', format: 'clip' }) })
					)
				)
			).toBe(403);
		}
	});

	it('lets a volunteer add, take and move, but not mark Posted, carry or archive', async () => {
		const vol = locals(['volunteer', 'creative:member']);
		const add = await boardPage.actions.add(
			ev({ locals: vol, url, request: form({ title: 'Quote', format: 'quote', week: WEEK }) })
		);
		const id = (add as { added: string }).added;
		expect(id).toBeTruthy();
		await boardPage.actions.take(ev({ locals: vol, url, request: form({ id }) }));
		await boardPage.actions.move(ev({ locals: vol, url, request: form({ id, stage: 'ready' }) }));
		const posted = await boardPage.actions.move(
			ev({ locals: vol, url, request: form({ id, stage: 'posted' }) })
		);
		expect(posted).toMatchObject({ status: 400 });
		expect((await getPost(db, id))!.state).toBe('ready');
		expect(
			await status(() => boardPage.actions.carry(ev({ locals: vol, url, request: form({ id }) })))
		).toBe(403);
		expect(
			await status(() => boardPage.actions.archive(ev({ locals: vol, url, request: form({ id }) })))
		).toBe(403);
	});

	it('lets the Creative leader (a grant on a volunteer) mark Posted, carry and archive', async () => {
		const lead = locals(['volunteer', 'creativeLead'], 'Pat');
		const p = await idea();
		await movePost(db, p.id, 'making', 'Sam', false);
		await movePost(db, p.id, 'ready', 'Sam', false);
		expect(
			await boardPage.actions.move(
				ev({ locals: lead, url, request: form({ id: p.id, stage: 'posted' }) })
			)
		).toEqual({ ok: true });
		expect((await getPost(db, p.id))!).toMatchObject({ state: 'posted', postedBy: 'Pat' });
	});

	it('shows a volunteer first names only, never the full rota name', async () => {
		const p = await idea();
		await setMaker(db, p.id, 'Sam Placeholder', true);
		const data = await boardPage.load(
			ev({ locals: locals(['volunteer', 'creative:member'], 'Jordan'), url, depends() {} })
		);
		const json = JSON.stringify(data);
		expect(json).toContain('"maker":"Sam"');
		expect(json).not.toContain('Placeholder');
		const card = await postPage.load(
			ev({
				locals: locals(['volunteer', 'creative:member'], 'Jordan'),
				url,
				params: { id: p.id },
				depends() {}
			})
		);
		expect(JSON.stringify((card as { post: unknown }).post)).not.toContain('Placeholder');
	});
});

describe('the Creative leader grant', () => {
	it('can be granted (the widened check) and only adds', async () => {
		const { grantRole, grantsFor } = await import('./role-grants');
		const r = await grantRole(db, { subject: 'Pat', kind: 'rota', role: 'creativeLead' }, 'Admin');
		expect(r.ok).toBe(true);
		expect(await grantsFor(db, { rota: 'Pat', email: '' })).toEqual(['creativeLead']);
	});
	it('lands a lead who is off the rota on the social desk', async () => {
		const { landingFor } = await import('./access');
		expect(landingFor({ role: 'guest', roles: ['guest', 'creativeLead'] })).toBe('/my/social');
		expect(landingFor({ role: 'volunteer', roles: ['volunteer', 'creativeLead'] })).toBe('/my');
	});
});
