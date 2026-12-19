// The order editor's data and actions over the real migrations (node:sqlite), slice 8 of
// docs/SERVICE-PAGE-PLAN.md: who gets the editor, starting from each source, a stale save that
// keeps the person's words, showing it on the page, and no setlist write without `band.manage`.
// Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { typedItem } from '#lib/order-typing.js';
import type { ServiceItem } from '#lib/service-order.js';
import { ensureBandServices, setBandMember } from '../band-rota';
import { listSetlist } from '../band-setlist';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { getServiceOrder, sharedOrdersFor } from '../service-orders';
import type { ServiceDay, ServiceViewer } from './context';
import { applyOrderAction } from './order-actions';
import { orderEditor } from './order-editor';
import { orderPart } from './order';

const SUNDAY = '2026-12-06';
const BEFORE = '2026-11-29';
const TODAY = '2026-11-25';
const LEAD: AnyRole[] = ['worship:lead'];
const LEADER: AnyRole[] = ['coordinator'];

type Db = ReturnType<typeof memoryD1>;

async function ready(band = false) {
	const db = memoryD1();
	await seedRota(db, structuredClone(fixture) as Snapshot);
	if (band) {
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
		await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
	}
	return db;
}

const viewer = (roles: AnyRole[], acting = false): ServiceViewer => ({
	roles,
	rota: 'Lee',
	person: 'Lee',
	acting
});

async function dayOf(db: Db, date = SUNDAY, today = TODAY): Promise<ServiceDay> {
	return { date, today, rows: await servicesInRange(db, date, date), team: null };
}

async function firstTarget(db: Db, date = SUNDAY) {
	const rows = await servicesInRange(db, date, date);
	const row = rows.find((r) => !r.special)!;
	return { date, serviceId: row.id, service: 'Contemporary' };
}

const run = (db: Db, roles: AnyRole[], i: Parameters<typeof applyOrderAction>[3]) =>
	applyOrderAction(db, roles, 'Pat Example', i, { today: TODAY });

async function started(db: Db, source: 'usual' | 'blank' = 'usual', date = SUNDAY) {
	const t = await firstTarget(db, date);
	const r = await run(db, LEAD, { kind: 'start', ...t, source });
	expect(r.ok).toBe(true);
	return { t, r: r as Extract<typeof r, { ok: true }> };
}

describe('who gets the editor', () => {
	it('is in the data only for worship.manage, on a date still to come, never while acting', async () => {
		const db = await ready();
		const day = await dayOf(db);
		expect(await orderEditor(db, viewer(['volunteer']), day)).toBeNull();
		expect(await orderEditor(db, viewer(['pastor']), day)).toBeNull();
		expect(await orderEditor(db, viewer(LEAD, true), day)).toBeNull();
		expect(await orderEditor(db, viewer(LEAD), await dayOf(db, SUNDAY, '2026-12-07'))).toBeNull();
		const ed = await orderEditor(db, viewer(LEAD), day);
		expect(ed).not.toBeNull();
		expect(ed!.services.map((s) => s.service)).toEqual(
			expect.arrayContaining(['Traditional', 'Contemporary'])
		);
		// Nothing is made by opening the page: every service offers where to start.
		expect(ed!.services.every((s) => s.order === null)).toBe(true);
		const sources = ed!.services[0].starts.map((s) => s.source);
		expect(sources).toContain('usual');
		expect(sources[sources.length - 1]).toBe('blank');
		expect(await getServiceOrder(db, ed!.services[0].serviceId, 'Traditional')).toBeNull();
	});

	it('gives a volunteer the read-only tab with no working copy in their data', async () => {
		const db = await ready();
		await started(db);
		const p = await orderPart(db, viewer(['volunteer']), await dayOf(db));
		expect(p!.editor).toBeNull();
		expect(JSON.stringify(p)).not.toContain('"version"');
	});

	it('refuses every action to someone without worship.manage', async () => {
		const db = await ready();
		const t = await firstTarget(db);
		for (const roles of [['volunteer'], ['pastor'], ['worship:member']] as AnyRole[][])
			expect(await run(db, roles, { kind: 'start', ...t, source: 'usual' })).toMatchObject({
				ok: false,
				status: 404
			});
	});

	it('refuses an order on a past date or one the date does not hold', async () => {
		const db = await ready();
		const t = await firstTarget(db, '2026-11-22');
		expect(await run(db, LEAD, { kind: 'start', ...t, source: 'usual' })).toMatchObject({
			status: 404
		});
		const s = await firstTarget(db);
		expect(
			await run(db, LEAD, { kind: 'start', ...s, service: 'Nonsense', source: 'usual' })
		).toMatchObject({ status: 404 });
	});
});

describe('starting an order', () => {
	it('starts from the usual order', async () => {
		const db = await ready();
		const { r } = await started(db, 'usual');
		expect(r.items!.length).toBeGreaterThan(3);
		expect(r.version).toBe(1);
	});

	it('starts empty', async () => {
		const db = await ready();
		const { r } = await started(db, 'blank');
		expect(r.items).toEqual([]);
	});

	it("starts from the last one planned (last week's)", async () => {
		const db = await ready();
		const { t: prev, r } = await started(db, 'usual', BEFORE);
		const items = r.items!.slice(0, 2).map((i) => ({ ...i, title: `${i.title} (planned)` }));
		await run(db, LEAD, { kind: 'save', ...prev, items, version: r.version! });
		const ed = await orderEditor(db, viewer(LEAD), await dayOf(db));
		const cont = ed!.services.find((s) => s.service === 'Contemporary')!;
		const copy = cont.starts.find((s) => s.source === 'copy')!;
		expect(copy.label).toBe("Copy last week's");
		expect(copy.detail).toContain('29 November');
		expect(copy.count).toBe(2);
		const t = await firstTarget(db);
		const out = await run(db, LEAD, { kind: 'start', ...t, source: 'copy' });
		expect(out.ok && out.items!.map((i) => i.title)).toEqual(items.map((i) => i.title));
	});

	it('starts from the file that came in, and says what could not be placed', async () => {
		const db = await ready();
		const parsed = JSON.stringify({
			type: 'order',
			header: [],
			unplaced: 2,
			items: [
				{
					heading: 'CALL TO WORSHIP',
					title: 'Welcome',
					kind: 'other',
					who: 'Pat',
					hymn: null,
					notes: []
				},
				{
					heading: 'SONG OF PRAISE',
					title: 'Amber Hills',
					kind: 'song',
					who: '',
					hymn: null,
					notes: []
				}
			]
		});
		await db
			.prepare(
				`INSERT INTO worship_docs (id, status, sunday, service, kind, file_name, mime, bytes, sha256,
				 parsed, received_at, message_id, imported_at, updated_at, updated_by)
				 VALUES ('d1', 'active', ?, 'Contemporary', 'order', 'd1.docx', 'x', 1, 'x', ?, '2026-12-02T10:00:00Z', 'd1', 'x', 'x', 'x')`
			)
			.bind(SUNDAY, parsed)
			.run();
		const ed = await orderEditor(db, viewer(LEAD), await dayOf(db));
		const cont = ed!.services.find((s) => s.service === 'Contemporary')!;
		// The file is first: it is what "Plan this order" picks unless the person chooses another.
		expect(cont.starts[0]).toMatchObject({ source: 'document', count: 2 });
		expect(cont.starts[0].detail).toBe(
			'Came on 2 December. 2 lines could not be placed, check them.'
		);
		const t = await firstTarget(db);
		const out = await run(db, LEAD, { kind: 'start', ...t, source: 'document' });
		expect(out.ok).toBe(true);
		expect(out.ok && out.items!.map((i) => i.title)).toEqual([
			'Call to worship: Welcome',
			'Amber Hills'
		]);
		expect((await getServiceOrder(db, t.serviceId, t.service))!.source).toBe('document');
	});

	it('answers a second start of the same order with words, not a second row', async () => {
		const db = await ready();
		const { t } = await started(db);
		expect(await run(db, LEAD, { kind: 'start', ...t, source: 'blank' })).toMatchObject({
			ok: false,
			status: 409
		});
	});
});

describe('saving', () => {
	it('saves a reorder as one guarded write', async () => {
		const db = await ready();
		const { t, r } = await started(db);
		const items = [...r.items!].reverse();
		const out = await run(db, LEAD, { kind: 'save', ...t, items, version: r.version! });
		expect(out).toMatchObject({ ok: true, version: 2 });
		expect((await getServiceOrder(db, t.serviceId, t.service))!.items.map((i) => i.id)).toEqual(
			items.map((i) => i.id)
		);
	});

	it('a stale save changes nothing, says who changed it, and hands back their copy', async () => {
		const db = await ready();
		const { t, r } = await started(db);
		const theirs = r.items!.slice(1);
		await applyOrderAction(
			db,
			LEAD,
			'Jordan Example',
			{ kind: 'save', ...t, items: theirs, version: 1 },
			{ today: TODAY, now: new Date('2026-11-25T10:00:00Z') }
		);
		const mine: ServiceItem[] = r.items!.map((i) => ({ ...i, who: 'Sam' }));
		const out = await applyOrderAction(
			db,
			LEAD,
			'Pat Example',
			{ kind: 'save', ...t, items: mine, version: 1 },
			{ today: TODAY, now: new Date('2026-11-25T10:01:00Z') }
		);
		expect(out).toMatchObject({
			ok: false,
			status: 409,
			message: 'Jordan changed this a minute ago. Load their version.'
		});
		if (out.ok) throw new Error('should be stale');
		expect(out.stale!.version).toBe(2);
		expect(out.stale!.items.length).toBe(theirs.length);
		// Nothing of the stale save landed.
		const now = await getServiceOrder(db, t.serviceId, t.service);
		expect(now!.items.some((i) => i.who === 'Sam')).toBe(false);
	});

	it('refuses lines that are too long, beside the item', async () => {
		const db = await ready();
		const { t, r } = await started(db);
		const items = r.items!.map((i, n) => (n === 0 ? { ...i, title: 'x'.repeat(81) } : i));
		const out = await run(db, LEAD, { kind: 'save', ...t, items, version: 1 });
		expect(out).toMatchObject({ ok: false, status: 400 });
		if (!out.ok) expect(out.problems![items[0].id].title).toBeTruthy();
	});
});

describe('showing it on the page', () => {
	it('is a private draft until shown, then every reader gets it; taking it off puts the old one back', async () => {
		const db = await ready();
		const { t, r } = await started(db);
		expect(await sharedOrdersFor(db, [t.serviceId])).toEqual([]);
		const shown = await run(db, LEAD, { kind: 'share', ...t, version: r.version! });
		expect(shown).toMatchObject({ ok: true });
		expect((await sharedOrdersFor(db, [t.serviceId])).length).toBe(1);
		// The read-only tab now reads the hub's order.
		const p = await orderPart(db, viewer(['volunteer']), await dayOf(db));
		expect(p!.views.find((v) => v.service === 'Contemporary')?.from).toBe('hub');
		const off = await run(db, LEAD, {
			kind: 'unshare',
			...t,
			version: shown.ok ? shown.version! : 0
		});
		expect(off.ok).toBe(true);
		expect(await sharedOrdersFor(db, [t.serviceId])).toEqual([]);
	});

	it('starts again from a put-away order', async () => {
		const db = await ready();
		const { t, r } = await started(db);
		expect((await run(db, LEAD, { kind: 'restart', ...t, version: r.version! })).ok).toBe(true);
		const ed = await orderEditor(db, viewer(LEAD), await dayOf(db));
		expect(ed!.services.find((s) => s.service === 'Contemporary')!.order).toBeNull();
		expect((await run(db, LEAD, { kind: 'start', ...t, source: 'blank' })).ok).toBe(true);
	});
});

describe("the band's setlist", () => {
	it('is never written without band.manage', async () => {
		const db = await ready(true);
		const t = await firstTarget(db);
		const out = await run(db, LEADER, {
			kind: 'setlist',
			...t,
			title: 'Amber Hills',
			songKey: 'G'
		});
		expect(out).toMatchObject({ ok: false, status: 404 });
		const ed = await orderEditor(db, viewer(LEADER), await dayOf(db));
		expect(ed!.setlistEdit).toBe(false);
		const key = ed!.services.find((s) => s.service === 'Contemporary')!.bandKey!;
		expect(await listSetlist(db, key)).toEqual([]);
	});

	it('takes a song with band.manage, and the order then reads its key from the setlist', async () => {
		const db = await ready(true);
		const t = await firstTarget(db);
		const out = await run(db, LEAD, { kind: 'setlist', ...t, title: 'Amber Hills', songKey: 'G' });
		expect(out.ok).toBe(true);
		const ed = await orderEditor(db, viewer(LEAD), await dayOf(db));
		const cont = ed!.services.find((s) => s.service === 'Contemporary')!;
		expect(cont.setlist).toEqual([
			{ id: out.ok ? out.setlistId : 0, title: 'Amber Hills', songKey: 'G' }
		]);
	});
});

describe('9:00, 11:00 or both', () => {
	const other = (t: { serviceId: string }) => `${t.serviceId}|Traditional`;
	async function both(db: Db) {
		const { t, r } = await started(db, 'blank');
		const trad = { ...t, service: 'Traditional' };
		await run(db, LEAD, { kind: 'start', ...trad, source: 'blank' });
		const items = [
			{
				...typedItem({ kind: 'item', length: 300, title: 'Welcome' }, 'Gathering'),
				cues: { sound: 'Pastor mic' }
			},
			typedItem({ kind: 'song', length: 0, title: 'Amber Hills' }, 'Gathering')
		];
		const saved = await run(db, LEAD, { kind: 'save', ...t, items, version: r.version! });
		if (!saved.ok) throw new Error('not saved');
		return { t, trad, items: saved.items!, version: saved.version! };
	}
	const titles = async (db: Db, t: { serviceId: string; service: string }) =>
		(await getServiceOrder(db, t.serviceId, t.service))!.items
			.filter((i) => !i.archived)
			.map((i) => i.title);

	it('puts an item in the other order, lets a change follow, and takes it out again', async () => {
		const db = await ready();
		const { t, trad, items, version } = await both(db);
		const on = { kind: 'twin' as const, ...t, itemId: items[0].id, other: other(t), on: true };
		const put = await run(db, LEAD, { ...on, version });
		if (!put.ok) throw new Error(put.message);
		expect(put).toMatchObject({ others: true, version: version + 1 });
		expect(await titles(db, trad)).toEqual(['Welcome']);

		const next = put.items!.map((i) => (i.title === 'Welcome' ? { ...i, length: 240 } : i));
		const saved = await run(db, LEAD, { kind: 'save', ...t, items: next, version: put.version! });
		expect(saved).toMatchObject({ ok: true, others: true });
		const there = (await getServiceOrder(db, trad.serviceId, 'Traditional'))!;
		expect(there.items[0]).toMatchObject({ length: 240, cues: { sound: 'Pastor mic' } });

		const off = await run(db, LEAD, {
			...on,
			on: false,
			version: saved.ok ? saved.version! : 0
		});
		expect(off.ok).toBe(true);
		expect(await titles(db, trad)).toEqual([]);
		expect(await titles(db, t)).toEqual(['Welcome', 'Amber Hills']);
	});

	it('never adds a second copy when only the other half of it saved', async () => {
		const db = await ready();
		const { t, trad, items, version } = await both(db);
		const on = { kind: 'twin' as const, ...t, itemId: items[0].id, other: other(t), on: true };
		const put = await run(db, LEAD, { ...on, version });
		if (!put.ok) throw new Error(put.message);
		// As if this order's own save had failed: its item has no link, the copy is there.
		const bare = put.items!.map(({ twin: _, ...i }) => i);
		const back = await run(db, LEAD, { kind: 'save', ...t, items: bare, version: put.version! });
		if (!back.ok) throw new Error(back.message);
		const again = await run(db, LEAD, { ...on, version: back.version! });
		expect(again).toMatchObject({ ok: true, others: true });
		expect(await titles(db, trad)).toEqual(['Welcome']);
		const here = (await getServiceOrder(db, t.serviceId, t.service))!.items[0];
		const there = (await getServiceOrder(db, trad.serviceId, 'Traditional'))!.items[0];
		expect(here.twin).toBe(there.twin);
	});

	it('refuses a stale copy, an order not started, and someone without the job', async () => {
		const db = await ready();
		const { t, trad, items, version } = await both(db);
		const on = { kind: 'twin' as const, ...t, itemId: items[0].id, other: other(t), on: true };
		expect(await run(db, LEAD, { ...on, version: version - 1 })).toMatchObject({ status: 409 });
		expect(await run(db, ['volunteer'], { ...on, version })).toMatchObject({ status: 404 });
		const row = (await getServiceOrder(db, trad.serviceId, 'Traditional'))!;
		await run(db, LEAD, { kind: 'restart', ...trad, version: row.version });
		expect(await run(db, LEAD, { ...on, version })).toMatchObject({ status: 400 });
	});
});

describe('the history of an order', () => {
	const at = (m: number) => new Date(Date.UTC(2026, 10, 25, 10, m));
	const as = (db: Db, by: string, m: number, i: Parameters<typeof applyOrderAction>[3]) =>
		applyOrderAction(db, LEAD, by, i, { today: TODAY, now: at(m) });

	it('joins one person at work, names who and what, and puts a version back as a new line', async () => {
		const db = await ready();
		const t = await firstTarget(db);
		await as(db, 'Pat Example', 0, { kind: 'start', ...t, source: 'blank' });
		const a = typedItem({ kind: 'item', length: 300, title: 'Welcome' }, 'Gathering');
		const b = typedItem({ kind: 'item', length: 0, title: 'Prayer' }, 'Gathering');
		await as(db, 'Pat Example', 1, { kind: 'save', ...t, items: [a], version: 1 });
		await as(db, 'Pat Example', 3, { kind: 'save', ...t, items: [a, b], version: 2 });
		await as(db, 'Jordan Example', 5, { kind: 'save', ...t, items: [b], version: 3 });

		const read = async () => {
			const out = await as(db, 'Pat Example', 6, { kind: 'history', ...t });
			if (!out.ok) throw new Error(out.message);
			return out.history!;
		};
		const h = await read();
		expect(h.version).toBe(4);
		expect(h.entries.map((e) => [e.kind, e.by])).toEqual([
			['save', 'Jordan'],
			['save', 'Pat'],
			['start', 'Pat']
		]);
		expect(h.entries[0].changes).toEqual(['Removed Welcome']);
		expect(h.entries[0].current).toBe(true);
		expect(h.entries[1].changes).toEqual(['Added Welcome (5:00)', 'Added Prayer']);

		const back = { kind: 'restore' as const, ...t, historyId: h.entries[1].id };
		expect(await as(db, 'Pat Example', 7, { ...back, version: 3 })).toMatchObject({ status: 409 });
		const done = await as(db, 'Pat Example', 7, { ...back, version: 4 });
		expect(done.ok && done.items!.filter((i) => !i.archived).map((i) => i.title)).toEqual([
			'Welcome',
			'Prayer'
		]);
		const after = await read();
		expect(after.entries).toHaveLength(4);
		expect(after.entries[0]).toMatchObject({ kind: 'restore', changes: ['Added Welcome (5:00)'] });
	});

	it('never changes what the team sees, reads on a past day, and is closed to everyone else', async () => {
		const db = await ready();
		const { t, r } = await started(db);
		await run(db, LEAD, { kind: 'share', ...t, version: r.version! });
		const seen = JSON.stringify(await sharedOrdersFor(db, [t.serviceId]));
		await run(db, LEAD, { kind: 'save', ...t, items: [], version: 2 });
		const h = await run(db, LEAD, { kind: 'history', ...t });
		const first = h.ok ? h.history!.entries.at(-1)!.id : 0;
		await run(db, LEAD, { kind: 'restore', ...t, historyId: first, version: 3 });
		expect(JSON.stringify(await sharedOrdersFor(db, [t.serviceId]))).toBe(seen);

		const later = { today: '2026-12-20' };
		expect((await applyOrderAction(db, LEAD, 'Pat', { kind: 'history', ...t }, later)).ok).toBe(
			true
		);
		expect(
			await applyOrderAction(
				db,
				LEAD,
				'Pat',
				{ kind: 'restore', ...t, historyId: first, version: 4 },
				later
			)
		).toMatchObject({ status: 404 });
		for (const roles of [['volunteer'], ['pastor'], ['worship:member']] as AnyRole[][])
			expect(await run(db, roles, { kind: 'history', ...t })).toMatchObject({ status: 404 });
	});
});
