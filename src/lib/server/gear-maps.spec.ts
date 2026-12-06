// Booth maps over the real migrations (node:sqlite). Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { GearInput } from '#lib/gear.js';
import type { MapBox, MapInput } from '#lib/gear-map.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createGear, getGear, setGearArchived, updateGear } from './gear';
import { getMap, getViewMap, listMaps, mapsForGear, saveMap, setMapArchived } from './gear-maps';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const gearInput = (over: Partial<GearInput> = {}): GearInput => ({
	name: 'Desk',
	kind: 'desk',
	job: 'sound',
	room: 'Main Sanctuary',
	purpose: '',
	guides: [],
	state: 'working',
	notes: '',
	...over
});
const box = (id: string, x: number, label = id, gearId = ''): MapBox => ({
	id,
	gearId,
	label: gearId ? '' : label,
	x,
	y: 40,
	w: 160,
	h: 60,
	status: 'installed'
});
const input = (over: Partial<MapInput> = {}): MapInput => ({
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [box('boxaaa', 40, 'Desk'), box('boxbbb', 400, 'Stagebox')],
	lines: [
		{
			id: 'lineaaa',
			from: 'boxaaa',
			to: 'boxbbb',
			kind: 'audio',
			label: 'Ch 1-16',
			status: 'installed',
			fromPort: '',
			toPort: '',
			tag: ''
		}
	],
	...over
});

async function add(over: Partial<MapInput> = {}) {
	const r = await saveMap(db, 'Pat', '', input(over), '');
	if (!r.ok) throw new Error('save failed');
	return r;
}

describe('saveMap', () => {
	it('adds a map and reads it back', async () => {
		const r = await add();
		const m = await getMap(db, r.id);
		expect(m?.boxes).toHaveLength(2);
		expect(m?.lines[0]).toMatchObject({ from: 'boxaaa', to: 'boxbbb', kind: 'audio' });
		expect((await listMaps(db))[0]).toMatchObject({ room: 'Main Sanctuary', boxes: 2, lines: 1 });
	});

	it('defaults a line to a plain run of one channel', async () => {
		const r = await add();
		expect((await getMap(db, r.id))?.lines[0]).toMatchObject({ display: 'line', channels: 1 });
	});
	it('keeps jump tags and the channel count', async () => {
		const base = input();
		const r = await add({ lines: [{ ...base.lines[0], display: 'jump', channels: 16 }] });
		expect((await getMap(db, r.id))?.lines[0]).toMatchObject({ display: 'jump', channels: 16 });
		const bad = await saveMap(
			db,
			'Pat',
			'',
			input({ lines: [{ ...base.lines[0], channels: 500 }] }),
			''
		);
		expect(bad.ok).toBe(false);
	});

	it('keeps one live map per room', async () => {
		await add();
		const again = await saveMap(db, 'Pat', '', input({ name: 'Other' }), '');
		expect(again).toMatchObject({ ok: false, problems: { room: expect.any(String) } });
		expect(await listMaps(db)).toHaveLength(1);
	});

	it('is guarded by the updated_at the editor loaded', async () => {
		const r = await add();
		const ok = await saveMap(
			db,
			'Sam',
			r.id,
			input({ name: 'Renamed' }),
			r.updatedAt,
			new Date(Date.now() + 5000)
		);
		expect(ok.ok).toBe(true);
		// A second editor still holding the first copy is told so and overwrites nothing.
		const stale = await saveMap(db, 'Jordan', r.id, input({ name: 'Mine' }), r.updatedAt);
		expect(stale).toEqual({ ok: false, stale: true });
		expect((await getMap(db, r.id))?.name).toBe('Renamed');
	});

	it('archives what is left out, never deletes, and brings it back when put in again', async () => {
		const r = await add();
		const less = await saveMap(
			db,
			'Pat',
			r.id,
			input({ boxes: [box('boxaaa', 40, 'Desk')], lines: [] }),
			r.updatedAt,
			new Date(Date.now() + 1000)
		);
		expect(less.ok).toBe(true);
		expect((await getMap(db, r.id))?.boxes).toHaveLength(1);
		const rows = await db
			.prepare(`SELECT COUNT(*) AS n FROM gear_map_boxes`)
			.first<{ n: number }>();
		expect(rows?.n).toBe(2);
		if (!less.ok) return;
		await saveMap(db, 'Pat', r.id, input(), less.updatedAt, new Date(Date.now() + 2000));
		expect((await getMap(db, r.id))?.boxes).toHaveLength(2);
	});

	it('refuses a box that names gear that does not exist', async () => {
		const r = await saveMap(
			db,
			'Pat',
			'',
			input({ boxes: [box('boxaaa', 40, '', 'abcdef')], lines: [] }),
			''
		);
		expect(r).toMatchObject({ ok: false, problems: { boxes: expect.any(String) } });
	});

	it('does not let one map take over another map’s box ids', async () => {
		await add();
		const r = await saveMap(db, 'Pat', '', input({ room: 'Stream rack' }), '');
		expect(r).toMatchObject({ ok: false });
		expect(await listMaps(db)).toHaveLength(1);
	});

	it('audits ids and counts only', async () => {
		const r = await add();
		const { results } = await db
			.prepare(`SELECT detail FROM audit WHERE action LIKE 'gear.map.%'`)
			.all<{ detail: string }>();
		expect(results).toHaveLength(1);
		const d = JSON.parse(results[0].detail);
		expect(d).toEqual({ id: r.id, boxes: 2, lines: 1 });
	});
});

describe('the viewer copy', () => {
	it('takes name, state and kind from the live gear item', async () => {
		const g = await createGear(db, 'Pat', gearInput());
		if (!g.ok) throw new Error('gear');
		const r = await add({
			boxes: [box('boxaaa', 40, '', g.id), box('boxbbb', 400, 'Wall plate')],
			lines: []
		});
		await updateGear(db, 'Pat', g.id, gearInput({ name: 'Desk 2', state: 'watch' }));
		const v = await getViewMap(db, r.id);
		expect(v?.boxes[0].gear).toMatchObject({ name: 'Desk 2', state: 'watch', kind: 'desk' });
		expect(v?.boxes[1].gear).toBeNull();
		expect(await mapsForGear(db, g.id)).toEqual([{ id: r.id, name: 'Main room', boxId: 'boxaaa' }]);
	});

	it('marks a box whose gear was archived as gone', async () => {
		const g = await createGear(db, 'Pat', gearInput());
		if (!g.ok) throw new Error('gear');
		const r = await add({
			boxes: [box('boxaaa', 40, '', g.id), box('boxbbb', 400, 'Wall plate')],
			lines: []
		});
		await setGearArchived(db, 'Pat', g.id, true);
		const v = await getViewMap(db, r.id);
		expect(v?.boxes[0]).toMatchObject({ gone: true, gear: null });
		expect(await getGear(db, g.id)).toBeNull();
	});
});

describe('setMapArchived', () => {
	it('frees the room for a new map', async () => {
		const r = await add();
		expect(await setMapArchived(db, 'Pat', r.id, true)).toBe(true);
		expect(await listMaps(db)).toHaveLength(0);
		const second = await saveMap(
			db,
			'Pat',
			'',
			input({
				boxes: [box('boxccc', 40, 'Desk')],
				lines: []
			}),
			''
		);
		expect(second.ok).toBe(true);
		// The old one cannot come back while the room is taken.
		expect(await setMapArchived(db, 'Pat', r.id, false)).toBe(false);
	});
});

describe('gear photo', () => {
	it('must be a live library picture', async () => {
		const bad = await createGear(db, 'Pat', gearInput({ photo: 'media:nothing-here' }));
		expect(bad).toMatchObject({ ok: false, problems: { photo: expect.any(String) } });
		const odd = await createGear(db, 'Pat', gearInput({ photo: 'https://example.com/x.jpg' }));
		expect(odd).toMatchObject({ ok: false });
	});
});
