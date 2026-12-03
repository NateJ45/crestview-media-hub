// The youth account follow-ups over the real migrations (node:sqlite): the OK-to-post list
// (who sees it, that it never leaks, that it gates the people check), the approver rows in
// Needs you and For you, and the end-of-term review. Placeholder names throughout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { DEFAULT_SOCIAL_LISTS } from '#lib/social-lists.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { saveHubSettings } from './hub-settings';
import { createMedia } from './media';
import { addPost, getPost } from './social';
import {
	askForCheck,
	moveYouthPost,
	needsChange,
	setPeopleChecked,
	takeDown,
	youthSafety
} from './social-youth';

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
const okPage = await import('../../routes/(team)/my/social/ok-list/+page.server.js');
const termPage = await import('../../routes/(team)/my/social/term/+page.server.js');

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
const switchOn = () =>
	saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, youthAccount: true }, 'On for the test', 'Pat');
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = env.DB = memoryD1();
	env.MEDIA = memoryR2();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

const locals = (roles: AnyRole[], rota = 'Sam Placeholder'): App.Locals => ({
	user: { id: 'u1', email: 'sam@example.com', name: rota },
	rota,
	role: roles[0] as App.Locals['role'],
	roles,
	shared: false,
	onRota: roles[0] === 'volunteer'
});
const creator = locals(['guest', 'youthCreator'], 'Jordan');
const approver = locals(['guest', 'youthApprover'], 'Pat');
const lead = locals(['volunteer', 'creativeLead'], 'Lee');
const volunteer = locals(['volunteer'], 'Sam');
const coordinator = locals(['coordinator', 'coordinator'], 'Alex');
const admin = locals(['admin'], 'Admin');

const urlOf = (path = '/my/social?account=youth') => new URL(`https://hub.example${path}`);
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/my/social', { method: 'POST', body: f });
};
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
const ev = (o: Record<string, unknown>) => o as never;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = (e: never) => Promise<any>;

const youthIdea = async (title = 'Youth night recap') => {
	const r = await addPost(
		db,
		WEEK,
		{ title, format: 'photo-dump', platform: 'both', day: '2026-12-03' },
		'Jordan Placeholder',
		NOW,
		'youth'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.post;
};
const tickAll = async (id: string) => {
	const { tickStep } = await import('./social');
	for (const s of DEFAULT_SOCIAL_LISTS.youthCheck) await tickStep(db, id, s.id, true, 'Jordan');
};
const making = async () => {
	const p = await youthIdea();
	await moveYouthPost(db, p.id, 'making', 'Jordan', false);
	await tickAll(p.id);
	return p;
};
const okLoad = (who: App.Locals) =>
	status(() =>
		(okPage.load as Any)(
			ev({ locals: who, url: urlOf('/my/social/ok-list'), setHeaders() {}, depends() {} })
		)
	);
const okAct = (name: 'add' | 'end', who: App.Locals, o: Record<string, string>) =>
	(okPage.actions[name] as Any)(
		ev({ locals: who, url: urlOf('/my/social/ok-list'), request: form(o) })
	);
const addKid = async (firstName = 'Rowan') => {
	const r = await okAct('add', approver, { firstName, confirm: 'on' });
	if (!r?.added) throw new Error('add');
	return r.added as { id: string; firstName: string };
};

// ---------- the OK-to-post list ----------

describe('the OK to post list', () => {
	it('is a plain 404 for everyone while the switch is off', async () => {
		for (const who of [admin, coordinator, approver, creator]) expect(await okLoad(who)).toBe(404);
	});

	it('opens for youth approvers, coordinators and admins only', async () => {
		await switchOn();
		for (const who of [approver, coordinator, admin]) expect(await okLoad(who)).toBe('ok');
		for (const who of [creator, volunteer, lead]) expect(await okLoad(who)).toBe(403);
	});

	it('only approvers and admins change it; coordinators and creators get a 403', async () => {
		await switchOn();
		for (const who of [coordinator, creator, volunteer])
			expect(await status(() => okAct('add', who, { firstName: 'Rowan', confirm: 'on' }))).toBe(
				403
			);
		const a = await okAct('add', admin, { firstName: 'Rowan', confirm: 'on' });
		expect(a.added.id).toMatch(/^Y-[A-HJ-NP-Z2-9]{4}$/);
		const b = await addKid('Rowan');
		expect(b.id).not.toBe(a.added.id); // two Rowans tell apart by the reference
		for (const who of [coordinator, creator])
			expect(await status(() => okAct('end', who, { id: b.id, reason: 'left' }))).toBe(403);
		expect((await okAct('end', approver, { id: b.id, reason: 'left' })).ended).toBe(b.id);
		// Ended, never deleted.
		const data = await (okPage.load as Any)(
			ev({ locals: coordinator, url: urlOf(), setHeaders() {}, depends() {} })
		);
		expect(data.live.map((e: { id: string }) => e.id)).toEqual([a.added.id]);
		expect(data.ended).toMatchObject([{ id: b.id, reason: 'left', by: 'Pat' }]);
		expect(data.canManage).toBe(false);
	});

	it('keeps a first name only, and needs the permission tick', async () => {
		await switchOn();
		for (const firstName of [
			'Rowan Smith Jones',
			'rowan@example.com',
			'Rowan 2',
			'555 0100',
			'',
			'R.'
		])
			expect((await okAct('add', approver, { firstName, confirm: 'on' })).status, firstName).toBe(
				400
			);
		expect((await okAct('add', approver, { firstName: 'Rowan' })).status).toBe(400);
		expect(
			(await okAct('add', approver, { firstName: '  Mary  Kate ', confirm: 'on' })).added.firstName
		).toBe('Mary Kate');
		expect(
			(await okAct('add', approver, { firstName: "Zoë O'Neil-Ray", confirm: 'on' })).added
		).toBeTruthy();
		// The audit row carries the reference, never the name.
		const { results } = await db
			.prepare(`SELECT detail FROM audit WHERE action LIKE 'youth.ok%'`)
			.all<{ detail: string }>();
		expect(results.length).toBeGreaterThan(0);
		for (const r of results) expect(r.detail).not.toMatch(/Mary|Zo/);
	});

	it('gates the people check: picking someone who later leaves the list undoes it', async () => {
		await switchOn();
		const kid = await addKid('Rowan');
		const p = await making();
		const pick = (who: App.Locals, ids: string[]) => {
			const f = new FormData();
			for (const id of ids) f.append('ok', id);
			return (postPage.actions.okPeople as Any)(
				ev({
					locals: who,
					url: urlOf(),
					params: { id: p.id },
					request: new Request('https://hub.example/x', { method: 'POST', body: f })
				})
			);
		};
		// A creator cannot pick people.
		expect(await status(() => pick(creator, [kid.id]))).toBe(403);
		expect((await pick(approver, [kid.id])).peopleSaved).toBe(true);
		await setPeopleChecked(db, p.id, true, 'Pat');
		expect((await youthSafety(db, (await getPost(db, p.id))!)).ok).toBe(true);
		await okAct('end', approver, { id: kid.id, reason: 'withdrawn' });
		const after = await youthSafety(db, (await getPost(db, p.id))!);
		expect(after).toMatchObject({ peopleChecked: false, listEnded: 1, ok: false });
		expect((await moveYouthPost(db, p.id, 'ready', 'Pat', true)) as unknown).toMatchObject({
			ok: false,
			problem: 'people'
		});
		// An ended entry cannot be picked again; taking it off clears the block.
		expect((await pick(approver, [kid.id])).status).toBe(400);
		expect((await pick(approver, [])).peopleSaved).toBe(true);
		expect((await youthSafety(db, (await getPost(db, p.id))!)).ok).toBe(true);
	});

	it('never reaches a youth creator: no names on the card, no flag, no queue', async () => {
		await switchOn();
		const kid = await addKid('Rowan');
		const p = await making();
		const f = new FormData();
		f.append('ok', kid.id);
		await (postPage.actions.okPeople as Any)(
			ev({
				locals: approver,
				url: urlOf(),
				params: { id: p.id },
				request: new Request('https://hub.example/x', { method: 'POST', body: f })
			})
		);
		await okAct('end', approver, { id: kid.id, reason: 'withdrawn' });
		const card = await (postPage.load as Any)(
			ev({ locals: creator, url: urlOf(), params: { id: p.id }, depends() {} })
		);
		expect(card.okPeople).toBeNull();
		expect(card.youthSafety.listEnded).toBe(false);
		expect(JSON.stringify(card)).not.toContain('Rowan');
		expect(JSON.stringify(card)).not.toContain(kid.id);
		const board = await (boardPage.load as Any)(
			ev({ locals: creator, url: urlOf(), depends() {} })
		);
		expect(board.canYouthOversee).toBe(false);
		expect(JSON.stringify(board)).not.toContain('Rowan');
		// The approver does see who is picked.
		const mine = await (postPage.load as Any)(
			ev({ locals: approver, url: urlOf(), params: { id: p.id }, depends() {} })
		);
		expect(mine.okPeople).toMatchObject([
			{ id: kid.id, firstName: 'Rowan', linked: true, ended: true }
		]);
		expect(mine.youthSafety.listEnded).toBe(true);
	});

	it(
		'is read in one place only: no other module touches the tables',
		{ timeout: 30_000 },
		async () => {
			const { execFileSync } = await import('node:child_process');
			// git grep -l exits 1 when nothing matches; the table is always in youth-ok.ts.
			const out = execFileSync(
				'git',
				['grep', '-liE', '(from|join|into|update)[[:space:]]+youth_ok', '--', 'src'],
				{
					encoding: 'utf8'
				}
			);
			const hits = out
				.split(/\r?\n/)
				.map((p) => p.trim())
				.filter((p) => p && !p.endsWith('.spec.ts'));
			expect(hits).toEqual(['src/lib/server/youth-ok.ts']);
		}
	);
});

// ---------- the approver's queue ----------

describe('Needs you and For you for youth approvers', () => {
	it('lists waiting youth posts with the first name only, for approvers while the switch is on', async () => {
		const { youthQueueFor } = await import('./social-youth');
		const p = await making();
		await askForCheck(db, p.id, 'Jordan Placeholder');
		expect((await youthQueueFor(db, admin.roles)).waiting).toEqual([]); // switch off
		await switchOn();
		const q = await youthQueueFor(db, approver.roles);
		expect(q.waiting).toMatchObject([{ id: p.id, from: 'Jordan' }]);
		expect(JSON.stringify(q)).not.toContain('Placeholder');
		for (const who of [coordinator, creator, volunteer])
			expect((await youthQueueFor(db, who.roles)).waiting).toEqual([]);
		// Sent back or approved, it leaves the queue.
		await needsChange(db, p.id, 'Crop the sign out', 'Pat');
		expect((await youthQueueFor(db, approver.roles)).waiting).toEqual([]);
	});

	it('draws the rows in Needs you and an answer-type For you item that never pushes', async () => {
		const { adminQueue, queueInputFrom } = await import('#lib/admin-queue.js');
		const { KIND_META } = await import('#lib/notices.js');
		const base = { confirmCard: { date: null, cant: [] }, weeks: [], offers: [], signOffs: [] };
		const rows = adminQueue(
			queueInputFrom(
				{ ...base, youth: { waiting: ['Jordan', 'Jordan', 'Sam'], endedPosted: 1 } },
				{ enquiries: 0, day: (d) => d, sync: 'ok' }
			)
		);
		expect(rows.find((r) => r.key === 'youth')).toMatchObject({
			title: '3 youth posts waiting for a check',
			detail: 'From Jordan, Sam. Check it on the Youth board.',
			href: '/my/social?account=youth',
			kind: 'Youth post'
		});
		expect(rows.find((r) => r.key === 'youth-ended')?.title).toContain(
			'no longer on the OK to post list'
		);
		expect(
			adminQueue(queueInputFrom(base, { enquiries: 0, day: (d) => d, sync: 'ok' })).some((r) =>
				r.key.startsWith('youth')
			)
		).toBe(false);
		expect(KIND_META['youth-check']).toMatchObject({ push: false, priority: 'answer' });
		expect(KIND_META['youth-check'].coordinator).toBeFalsy();

		await switchOn();
		const p = await making();
		await askForCheck(db, p.id, 'Jordan Placeholder');
		const { FOR_YOU_SOURCES } = await import('./for-you');
		const src = FOR_YOU_SOURCES.find((s) => s.kind === 'youth-check')!;
		expect(src.cap).toBe('social.youth.approve');
		const items = await src.load(db, { roles: approver.roles } as never, {} as never);
		expect(items).toMatchObject([
			{ title: 'Jordan asked for a check', href: `/my/social/${p.id}` }
		]);
		expect(await src.load(db, { roles: coordinator.roles } as never, {} as never)).toEqual([]);
	});
});

// ---------- the term review ----------

describe('the end-of-term review', () => {
	const termLoad = (who: App.Locals, q = '') =>
		(termPage.load as Any)(
			ev({ locals: who, url: urlOf(`/my/social/term${q}`), setHeaders() {}, depends() {} })
		);
	const save = (who: App.Locals, o: Record<string, string>) =>
		(termPage.actions.save as Any)(
			ev({ locals: who, url: urlOf('/my/social/term'), request: form(o) })
		);

	it('404s while off and opens for approvers, coordinators and admins only', async () => {
		expect(await status(() => termLoad(admin))).toBe(404);
		await switchOn();
		for (const who of [approver, coordinator, admin])
			expect(await status(() => termLoad(who))).toBe('ok');
		for (const who of [creator, volunteer, lead])
			expect(await status(() => termLoad(who))).toBe(403);
		for (const who of [creator, volunteer])
			expect(await status(() => save(who, { term: '2026-fall', change: 'x' }))).toBe(403);
	});

	it('counts the term from the youth cards, with take-downs by reason and no names', async () => {
		await switchOn();
		const p = await making();
		await setPeopleChecked(db, p.id, true, 'Pat');
		expect((await moveYouthPost(db, p.id, 'ready', 'Pat', true)).ok).toBe(true);
		expect((await moveYouthPost(db, p.id, 'posted', 'Pat', true)).ok).toBe(true);
		expect((await takeDown(db, p.id, 'asked-parent', 'Pat')).ok).toBe(true);
		const d = await termLoad(coordinator);
		expect(d.term).toMatchObject({ slug: '2026-fall', words: 'Fall 2026' });
		expect(d.facts).toMatchObject({ posted: 1, makers: 0, takenDownTotal: 1 });
		expect(d.facts.takenDown).toEqual([
			{ key: 'asked-parent', label: 'Asked by a parent', count: 1 }
		]);
		expect(d.next).toBeNull();
		expect(JSON.stringify(d.facts)).not.toMatch(/Jordan|Pat/);
		// Last term had nothing.
		expect((await termLoad(coordinator, '?term=2026-summer')).facts.posted).toBe(0);
	});

	it('saves the written part as a documents row and keeps every version', async () => {
		await switchOn();
		expect(
			(
				await save(coordinator, {
					term: '2026-fall',
					wentWell: 'Recaps',
					change: 'Post sooner',
					worries: '0'
				})
			).saved
		).toBe(true);
		expect(
			(
				await save(approver, {
					term: '2026-fall',
					wentWell: 'Recaps and polls',
					change: 'Post sooner',
					worries: '1'
				})
			).saved
		).toBe(true);
		const d = await termLoad(admin);
		expect(d.words).toEqual({ wentWell: 'Recaps and polls', change: 'Post sooner', worries: 1 });
		expect(d.saved.by).toBe('Pat');
		const rev = await db
			.prepare(
				`SELECT COUNT(*) AS n FROM document_revisions r JOIN documents d ON d.id = r.document_id WHERE d.kind = 'youth-term'`
			)
			.first<{ n: number }>();
		expect(rev!.n).toBeGreaterThanOrEqual(4);
		expect((await save(admin, { term: '2026-fall', worries: 'lots' })).status).toBe(400);
		expect((await save(admin, { term: '2027-spring', change: 'x' })).status).toBe(400);
		expect((await save(admin, { term: 'nope', change: 'x' })).status).toBe(400);
	});
});
