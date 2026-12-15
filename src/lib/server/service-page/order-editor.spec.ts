// The order editor's data and actions over the real migrations (node:sqlite), slice 8 of
// docs/SERVICE-PAGE-PLAN.md: who gets the editor, starting from each source, a stale save that
// keeps the person's words, showing it on the page, and no setlist write without `band.manage`.
// Placeholder names only.
import { describe, expect, it } from 'vitest';
import fixture from '../../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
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
		expect(p!.order.week.Contemporary?.from).toBe('hub');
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
