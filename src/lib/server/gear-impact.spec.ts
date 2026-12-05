// Booth map slice 7: the impact line for an item and a fault, and the "Worth replacing?" rows.
// Placeholder names only; every function here reads and writes nothing.
import { beforeEach, describe, expect, it } from 'vitest';
import type { MapBox, MapLine } from '#lib/gear-map.js';
import type { GearInput } from '#lib/gear.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { reportFault } from './faults';
import { createGear } from './gear';
import { getViewMap, saveMap } from './gear-maps';
import { impactForGear, impactLinesFor, replacementRows } from './gear-impact';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const NOW = new Date('2026-11-29T15:00:00Z');
const base: GearInput = {
	name: 'Item',
	kind: 'other',
	job: '',
	room: 'Room A',
	purpose: '',
	guides: [],
	state: 'working',
	notes: ''
};
const gear = async (name: string, over: Partial<GearInput> = {}) => {
	const r = await createGear(db, 'Sam', { ...base, name, ...over }, NOW);
	if (!r.ok) throw new Error('gear');
	return r.id;
};
const box = (id: string, x: number, gearId: string, label = ''): MapBox => ({
	id,
	gearId,
	label,
	x,
	y: 40,
	w: 160,
	h: 60,
	status: 'installed'
});
const line = (id: string, from: string, to: string): MapLine => ({
	id,
	from,
	to,
	kind: 'audio',
	label: '',
	status: 'installed',
	fromPort: '',
	toPort: '',
	tag: ''
});

async function room() {
	const desk = await gear('Desk', { installedYear: 2014 });
	const stage = await gear('Stagebox');
	const m = await saveMap(
		db,
		'Sam',
		'',
		{
			name: 'Main room',
			room: 'Room A',
			width: 1200,
			height: 800,
			boxes: [
				box('boxaaa', 40, desk),
				box('boxbbb', 400, stage),
				box('boxccc', 760, '', 'Stream PC')
			],
			lines: [line('lineaaa', 'boxaaa', 'boxbbb'), line('linebbb', 'boxbbb', 'boxccc')]
		},
		''
	);
	if (!m.ok) throw new Error('map');
	return { desk, stage, mapId: m.id };
}

describe('impact reads', () => {
	it('says what an item takes down, per map', async () => {
		const { desk, stage } = await room();
		const [a] = await impactForGear(db, desk);
		expect(a.line).toBe('If this is out, Stagebox and Stream PC lose signal.');
		const [b] = await impactForGear(db, stage);
		expect(b.line).toBe('If this is out, Stream PC loses signal.');
		expect(await impactForGear(db, 'nothere')).toEqual([]);
	});

	it('gives a line for each item on a map in one pass', async () => {
		const { desk, stage } = await room();
		const lines = await impactLinesFor(db, [desk, stage, 'nothere']);
		expect(Object.keys(lines).sort()).toEqual([desk, stage].sort());
		expect(lines[stage]).toContain('Stream PC');
	});
});

describe('worth replacing', () => {
	it('ranks by open reports, then recent ones and age, and leaves healthy boxes out', async () => {
		const { desk, stage, mapId } = await room();
		const r = await reportFault(
			db,
			'Pat',
			{ gearId: stage, what: 'It crackles', stopping: 'no' },
			{ now: new Date() }
		);
		expect(r.ok).toBe(true);
		const view = (await getViewMap(db, mapId))!;
		const rows = await replacementRows(db, view);
		expect(rows.map((x) => x.name)).toEqual(['Stagebox', 'Desk']);
		expect(rows[0].reasons[0]).toBe('1 open report');
		expect(rows[1].reasons).toEqual(['installed in 2014', '2 boxes depend on it']);
		expect(rows.every((x) => x.gearId !== '')).toBe(true);
		expect(desk).toBeTruthy();
	});

	it('is an empty list for a healthy room', async () => {
		const { mapId } = await room();
		await db.prepare(`UPDATE gear SET installed_year = NULL`).run();
		const view = (await getViewMap(db, mapId))!;
		expect(await replacementRows(db, view)).toEqual([]);
	});
});
