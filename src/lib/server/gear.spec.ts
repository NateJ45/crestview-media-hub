// Gear, faults and panic cards over the real migrations (node:sqlite). Placeholder content
// only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import type { GearInput } from '#lib/gear.js';
import { PANIC_DRAFTS, cleanPanic, panicSlug, sortForJobs } from '#lib/panic.js';
import { churchLocal, cleanFaultInput, faultCounts } from '#lib/faults.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	createGear,
	getGear,
	listGear,
	listGearPrivate,
	setGearArchived,
	updateGear
} from './gear';
import {
	FAULT_LIMITS,
	listFaults,
	openFaultCounts,
	openFaultsFor,
	reportFault,
	setFaultArchived,
	setFaultState,
	stoppingFaults
} from './faults';
import { loadPanicDeck, listPanicRecords, savePanicCard, setPanicArchived } from './panic-cards';
import { buildSearchIndex } from './search-sources';

// The routes read `env` from cloudflare:workers; give the adapter's stand-in a database.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
	env.DB = db;
});

const NOW = new Date('2026-11-29T15:00:00Z');
const mic: GearInput = {
	name: 'Handheld mic 1',
	kind: 'mic',
	job: 'sound',
	room: 'Room A',
	purpose: 'For readers.',
	guides: ['sound/handheld'],
	state: 'working',
	notes: 'Private note.'
};

async function addMic(over: Partial<GearInput> = {}) {
	const r = await createGear(db, 'Sam', { ...mic, ...over }, NOW);
	if (!r.ok) throw new Error('not added');
	return r.id;
}

const report = (gearId: string | null, over: Record<string, unknown> = {}, now = NOW) =>
	reportFault(db, 'Pat', { gearId, what: 'It crackles', stopping: 'no', ...over }, { now });

describe('gear', () => {
	it('adds, changes, archives and audits; the public read never has notes', async () => {
		const id = await addMic();
		expect(id).toMatch(/^[2-9a-z]{6}$/);
		const item = await getGear(db, id);
		expect(item).toMatchObject({ name: 'Handheld mic 1', state: 'working' });
		expect(JSON.stringify(await listGear(db))).not.toContain('Private note');
		expect((await listGearPrivate(db))[0].notes).toBe('Private note.');
		expect((await updateGear(db, 'Sam', id, { ...mic, state: 'watch' }, NOW)).ok).toBe(true);
		expect(await setGearArchived(db, 'Sam', id, true, NOW)).toBe(true);
		expect(await getGear(db, id)).toBeNull();
		expect(await listGearPrivate(db, { archived: true })).toHaveLength(1);
		expect(await setGearArchived(db, 'Sam', id, false, NOW)).toBe(true);
		const { results } = await db.prepare(`SELECT action FROM audit`).all<{ action: string }>();
		expect(results.map((r) => r.action)).toEqual([
			'gear.add',
			'gear.change',
			'gear.archive',
			'gear.unarchive'
		]);
	});

	it('says what is wrong with a bad item and has no column for secrets', async () => {
		const r = await createGear(db, 'Sam', { ...mic, name: ' ', kind: 'toaster', state: 'broken' });
		expect(r).toMatchObject({ ok: false });
		expect(Object.keys((r as { problems: object }).problems).sort()).toEqual([
			'kind',
			'name',
			'state'
		]);
		const cols = db.raw.prepare(`PRAGMA table_info(gear)`).all() as { name: string }[];
		expect(cols.map((c) => c.name).join(' ')).not.toMatch(/serial|password|ip|price|cost/);
	});
});

describe('faults', () => {
	it('takes a report, counts it, moves it and archives it without deleting', async () => {
		const gear = await addMic();
		const r = await report(gear, { stopping: 'yes', service: 'Traditional' });
		expect(r).toMatchObject({ ok: true, repeated: false });
		expect(await openFaultCounts(db)).toEqual({ [gear]: 1 });
		expect(await stoppingFaults(db)).toMatchObject([
			{ title: 'Handheld mic 1', what: 'It crackles' }
		]);
		const open = await openFaultsFor(db, gear);
		expect(JSON.stringify(open)).not.toContain('Pat');
		const id = open[0].id;
		expect(await setFaultState(db, 'Sam', id, 'looking', NOW)).toBe(true);
		expect(await stoppingFaults(db)).toEqual([]);
		expect(await setFaultState(db, 'Sam', id, 'gone', NOW)).toBe(false);
		await setFaultState(db, 'Sam', id, 'fixed', NOW);
		expect(await openFaultsFor(db, gear)).toEqual([]);
		expect(await setFaultArchived(db, 'Sam', id, true, NOW)).toBe(true);
		expect(await listFaults(db)).toEqual([]);
		expect(await listFaults(db, { archived: true })).toHaveLength(1);
	});

	it('keeps the report when the item is unknown, and ignores a double tap', async () => {
		const r = await report('zzzzzz');
		expect(r.ok).toBe(true);
		expect((await listFaults(db))[0].gearId).toBeNull();
		expect(await report('zzzzzz')).toMatchObject({ ok: true, repeated: true });
		expect(await listFaults(db)).toHaveLength(1);
	});

	it('limits one person in an hour', async () => {
		for (let i = 0; i < FAULT_LIMITS.perHour; i++)
			expect((await report(null, { what: `Thing ${i}` })).ok).toBe(true);
		expect(await report(null, { what: 'One more' })).toEqual({ ok: false, reason: 'limited' });
		const later = new Date(NOW.getTime() + 3_700_000);
		expect((await report(null, { what: 'One more' }, later)).ok).toBe(true);
	});

	it('fills in now on the church clock and refuses nonsense', () => {
		const ok = cleanFaultInput({ what: ' x ', stopping: 'no' }, NOW);
		expect(ok).toMatchObject({ ok: true, value: { happenedAt: churchLocal(NOW), what: 'x' } });
		expect(churchLocal(NOW)).toBe('2026-11-29T10:00');
		const bad = cleanFaultInput(
			{ what: '', stopping: 'maybe', happenedAt: '2027-01-01T10:00', service: 'Evening' },
			NOW
		);
		expect(bad.ok).toBe(false);
		if (!bad.ok)
			expect(Object.keys(bad.problems).sort()).toEqual([
				'happenedAt',
				'service',
				'stopping',
				'what'
			]);
	});

	it('keeps a special service by its name, and stores it', async () => {
		const clean = cleanFaultInput(
			{ what: 'x', stopping: 'no', service: 'special:Late carol service' },
			NOW
		);
		expect(clean).toMatchObject({ value: { service: '', special: 'Late carol service' } });
		const mic = await addMic();
		await report(mic, { service: 'special:Late carol service' });
		expect((await listFaults(db))[0]).toMatchObject({ service: '', special: 'Late carol service' });
	});

	it('counts per item so repeat offenders come first', async () => {
		const a = await addMic();
		const b = await addMic({ name: 'Camera 1', kind: 'camera' });
		await report(a);
		await report(b, { what: 'one' });
		await report(b, { what: 'two' });
		expect(faultCounts(await listFaults(db)).map((c) => [c.name, c.total])).toEqual([
			['Camera 1', 2],
			['Handheld mic 1', 1]
		]);
	});

	it('puts a new stopping fault in Needs you, ahead of the rest', () => {
		const queue = adminQueue(
			queueInputFrom(
				{
					confirmCard: { date: null, cant: [] },
					weeks: [],
					offers: [],
					signOffs: [],
					faults: [{ title: 'Camera 1', what: 'No picture' }]
				},
				{ enquiries: 1, day: (d) => d, sync: 'ok' }
			)
		);
		expect(queue[0]).toMatchObject({
			key: 'faults',
			href: '/my/gear/faults',
			detail: 'No picture'
		});
	});
});

describe('panic cards', () => {
	it('ships 8 to 10 sound drafts, marked as drafts', async () => {
		expect(PANIC_DRAFTS.length).toBeGreaterThanOrEqual(8);
		expect(PANIC_DRAFTS.length).toBeLessThanOrEqual(10);
		for (const d of PANIC_DRAFTS) expect(cleanPanic(d).ok).toBe(true);
		const records = await listPanicRecords(db);
		expect(records.every((c) => c.draft && !c.archived)).toBe(true);
	});

	it('puts your own job first, then any job, then the rest', () => {
		const cards = [{ job: 'cam' }, { job: '' }, { job: 'sound' }] as const;
		expect(sortForJobs(cards, ['sound']).map((c) => c.job)).toEqual(['sound', '', 'cam']);
	});

	it('saves over a draft, refuses a stale save, adds, archives and brings back', async () => {
		const gear = await addMic();
		const edit = {
			...PANIC_DRAFTS[0],
			gear: [gear],
			tries: [{ text: 'Check mute', guide: 'no-such-guide' }]
		};
		expect(await savePanicCard(db, 'Sam', edit.slug, edit, '', NOW)).toEqual({
			ok: true,
			slug: edit.slug
		});
		const stale = await savePanicCard(db, 'Sam', edit.slug, edit, '', NOW);
		expect(stale.ok).toBe(false);
		let card = (await loadPanicDeck(db)).cards.find((c) => c.slug === edit.slug)!;
		expect(card.draft).toBe(false);
		expect(card.gear[0].name).toBe('Handheld mic 1');
		expect(card.tries[0].guide).toBeNull();

		// A new card gets a slug from its words; the same words again get a number.
		const slug = panicSlug(edit.title);
		for (const expected of [slug, `${slug}-2`]) {
			expect(await savePanicCard(db, 'Sam', null, edit, '', NOW)).toEqual({
				ok: true,
				slug: expected
			});
		}

		const draft = PANIC_DRAFTS[1].slug;
		expect(await setPanicArchived(db, 'Sam', draft, true, NOW)).toBe(true);
		expect((await loadPanicDeck(db)).cards.some((c) => c.slug === draft)).toBe(false);
		expect(await setPanicArchived(db, 'Sam', draft, false, NOW)).toBe(true);
		card = (await loadPanicDeck(db)).cards.find((c) => c.slug === draft)!;
		expect(card).toBeTruthy();
	});

	it('is searchable for the team and never for worship-only readers', async () => {
		await addMic();
		const find = async (roles: Parameters<typeof buildSearchIndex>[1]['roles']) =>
			(await buildSearchIndex(db, { roles, rota: 'Pat', today: '2026-11-29' })).items;
		const mine = await find(['volunteer', 'av:member']);
		expect(mine.find((i) => i.key === 'panic:camera-black')?.href).toBe(
			'/my/help?card=camera-black'
		);
		expect(JSON.stringify(mine)).not.toContain('Private note');
		const worship = await find(['guest', 'worship']);
		expect(
			worship.some((i) => i.href.startsWith('/my/gear') || i.href.startsWith('/my/help'))
		).toBe(false);
	});
});

describe('guards on the routes', () => {
	// A volunteer here is an AV volunteer: gear and faults are the AV team's (av:member).
	const locals = (
		role: string | null,
		roles: string[] = role === 'volunteer' ? ['volunteer', 'av:member'] : role ? [role] : []
	) =>
		({
			role,
			roles,
			rota: role ? 'Pat' : null,
			user: role ? { id: 'u', email: 'pat@example.com' } : null,
			shared: false
		}) as unknown as App.Locals;
	const thrown = async (fn: () => unknown) => {
		try {
			await fn();
		} catch (e) {
			return e;
		}
		return null;
	};
	const event = (path: string, who: App.Locals, init?: RequestInit) => {
		const url = new URL(`https://hub.example.org${path}`);
		return {
			url,
			locals: who,
			request: new Request(url, init),
			params: {} as Record<string, string>
		};
	};
	const post = (body: Record<string, string>) => ({
		method: 'POST',
		body: new URLSearchParams(body)
	});

	it('sends a signed-out sticker scan to sign-in and back, and a signed-in one to the item', async () => {
		const { GET } = await import('../../routes/g/[id]/+server');
		const go = (who: App.Locals, id: string) =>
			thrown(() => GET({ ...event(`/g/${id}`, who), params: { id } } as never));
		const out = await go(locals(null), 'abc234');
		expect(isRedirect(out) && out.location).toBe('/sign-in?next=%2Fg%2Fabc234');
		const inn = await go(locals('volunteer'), 'ABC234');
		expect(isRedirect(inn) && inn.location).toBe('/my/gear/abc234');
		const worship = await go(locals('guest', ['guest', 'worship']), 'abc234');
		expect(isHttpError(worship) && worship.status).toBe(403);
		// A Creative-only volunteer (no AV team) has no gear (docs/TEAM-AUDIENCES-PLAN.md slice 5).
		const creative = await go(locals('volunteer', ['volunteer', 'creative:member']), 'abc234');
		expect(isHttpError(creative) && creative.status).toBe(403);
		const bad = await go(locals('volunteer'), 'nope');
		expect(isHttpError(bad) && bad.status).toBe(404);
	});

	it('refuses every leader load and action to a volunteer', async () => {
		const pages = {
			gear: await import('../../routes/(admin)/admin/gear/+page.server'),
			stickers: await import('../../routes/(admin)/admin/gear/stickers/+page.server'),
			faults: await import('../../routes/(admin)/admin/faults/+page.server'),
			panic: await import('../../routes/(admin)/admin/panic/+page.server'),
			card: await import('../../routes/(admin)/admin/panic/[slug]/+page.server')
		};
		for (const [name, mod] of Object.entries(pages)) {
			const calls = [
				mod.load,
				...Object.values((mod as { actions?: Record<string, unknown> }).actions ?? {})
			] as ((e: never) => unknown)[];
			for (const call of calls) {
				const e = await thrown(() =>
					call({ ...event('/admin', locals('volunteer'), post({})), depends: () => {} } as never)
				);
				expect(isHttpError(e) && e.status, name).toBe(403);
			}
		}
	});

	it('takes the reporter from the session, never the form', async () => {
		const gear = await addMic();
		const { actions } = await import('../../routes/(team)/my/gear/[id]/+page.server');
		await actions.report({
			...event(
				`/my/gear/${gear}`,
				locals('volunteer'),
				post({ what: 'No sound', stopping: 'yes', person: 'Jordan' })
			),
			params: { id: gear }
		} as never);
		expect((await listFaults(db))[0].person).toBe('Pat');
	});

	it('logs a card outcome with the step, fixed or still broken', async () => {
		const gear = await addMic();
		await savePanicCard(db, 'Sam', 'camera-black', {
			...PANIC_DRAFTS.find((d) => d.slug === 'camera-black')!,
			gear: [gear]
		});
		const { POST } = await import('../../routes/(team)/my/help/report/+server');
		const send = (body: unknown, who = locals('volunteer')) =>
			POST(
				event('/my/help/report', who, {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify(body)
				}) as never
			);
		expect((await send({ card: 'camera-black', step: 2, fixed: true })).status).toBe(200);
		expect((await send({ card: 'slides-frozen', step: 9, stopping: true })).status).toBe(200);
		expect((await send({ card: 'no-such-card' })).status).toBe(404);
		const faults = await listFaults(db);
		const fixed = faults.find((f) => f.card === 'camera-black')!;
		expect(fixed).toMatchObject({ state: 'fixed', step: 2, gearId: gear, person: 'Pat' });
		const broken = faults.find((f) => f.card === 'slides-frozen')!;
		expect(broken).toMatchObject({ state: 'new', step: null, stopping: true });
		const e = await thrown(() => send({ card: 'camera-black' }, locals(null)));
		expect(isRedirect(e)).toBe(true);
	});
});
