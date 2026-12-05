// Booth map upgrades: kinds, status, ports and tags, trace, suggestions. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	cableWords,
	downstreamOf,
	roundedPath,
	textVersion,
	traceOf,
	viewAs,
	type MapBox,
	type MapInput,
	type MapLine,
	type ViewBox
} from '#lib/gear-map.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { doneMapSuggestion, mapSuggestions, sendFeedback } from './feedback';
import { getMap, listMaps, saveMap } from './gear-maps';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const box = (
	id: string,
	x: number,
	label = id,
	status: MapBox['status'] = 'installed'
): MapBox => ({
	id,
	gearId: '',
	label,
	x,
	y: 40,
	w: 160,
	h: 60,
	status
});
const line = (id: string, from: string, to: string, over: Partial<MapLine> = {}): MapLine => ({
	id,
	from,
	to,
	kind: 'audio',
	label: '',
	status: 'installed',
	fromPort: '',
	toPort: '',
	tag: '',
	...over
});
const input = (over: Partial<MapInput> = {}): MapInput => ({
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [
		box('boxaaa', 40, 'Desk'),
		box('boxbbb', 400, 'Stagebox'),
		box('boxccc', 760, 'Stream PC')
	],
	lines: [
		line('lineaaa', 'boxaaa', 'boxbbb', {
			fromPort: 'Out 2, program',
			toPort: 'In 3',
			tag: 'white tag'
		}),
		line('linebbb', 'boxbbb', 'boxccc')
	],
	...over
});

describe('kinds, status, ports', () => {
	it('keeps ports, tags and status through a save', async () => {
		const m = input();
		m.boxes[2].status = 'planned';
		m.lines[1].status = 'planned';
		const r = await saveMap(db, 'Pat', '', m, '');
		if (!r.ok) throw new Error('save failed');
		const back = await getMap(db, r.id);
		expect(back?.lines[0]).toMatchObject({
			fromPort: 'Out 2, program',
			toPort: 'In 3',
			tag: 'white tag'
		});
		expect(back?.boxes[2].status).toBe('planned');
		expect(back?.kind).toBe('signal');
	});

	it('refuses a status or a port it does not know', async () => {
		const m = input();
		(m.boxes[0] as { status: string }).status = 'hidden';
		expect((await saveMap(db, 'Pat', '', m, '')).ok).toBe(false);
		const n = input();
		n.lines[0].fromPort = 'x'.repeat(60);
		expect((await saveMap(db, 'Pat', '', n, '')).ok).toBe(false);
	});

	it('allows one live map per room and kind', async () => {
		expect((await saveMap(db, 'Pat', '', input(), '')).ok).toBe(true);
		expect((await saveMap(db, 'Pat', '', input(), '')).ok).toBe(false);
		const other = input({
			kind: 'shots',
			boxes: [box('shotaaa', 40, 'Spot'), box('shotbbb', 400, 'Spot 2')],
			lines: [line('shotline', 'shotaaa', 'shotbbb')]
		});
		const shots = await saveMap(db, 'Pat', '', other, '');
		expect(shots.ok).toBe(true);
		expect((await listMaps(db, { kind: 'signal' })).map((m) => m.kind)).toEqual(['signal']);
		expect(await listMaps(db)).toHaveLength(2);
	});

	it('keeps an existing map its own kind on save', async () => {
		const r = await saveMap(db, 'Pat', '', input({ kind: 'shots' }), '');
		if (!r.ok) throw new Error('save failed');
		const again = await saveMap(db, 'Pat', r.id, input({ kind: 'signal' }), r.updatedAt);
		expect(again.ok).toBe(true);
		expect((await getMap(db, r.id))?.kind).toBe('shots');
	});
});

const vb = (b: MapBox): ViewBox => ({ ...b, gear: null, gone: false });

describe('trace and impact', () => {
	const lines = [
		line('l1', 'a', 'b'),
		line('l2', 'b', 'c'),
		line('l3', 'c', 'd'),
		line('l4', 'x', 'c'),
		line('l5', 'd', 'b') // a loop back
	];
	it('lights everything upstream and downstream, and survives a loop', () => {
		const t = traceOf({ lines }, 'b');
		expect([...t.upstream].sort()).toEqual(['a', 'c', 'd', 'x']);
		expect([...t.downstream].sort()).toEqual(['c', 'd']);
		expect(t.boxes.has('b')).toBe(true);
	});
	it('says what loses signal when a box is out, never the box itself', () => {
		expect(downstreamOf({ lines }, 'a').sort()).toEqual(['b', 'c', 'd']);
		expect(downstreamOf({ lines }, 'd')).toEqual(['b', 'c']);
		expect(downstreamOf({ lines }, 'zzz')).toEqual([]);
	});
});

describe('Today and With plans', () => {
	const map = {
		boxes: [vb(box('a', 0)), vb(box('b', 200, 'b', 'planned')), vb(box('c', 400, 'c', 'retiring'))],
		lines: [line('l1', 'a', 'b'), line('l2', 'a', 'c', { status: 'retiring' })]
	};
	it('Today hides planned parts and shows retiring ones as normal', () => {
		const t = viewAs(map, 'today');
		expect(t.boxes.map((b) => `${b.id}:${b.status}`)).toEqual(['a:installed', 'c:installed']);
		expect(t.lines.map((l) => `${l.id}:${l.status}`)).toEqual(['l2:installed']);
	});
	it('With plans shows everything as it is', () => {
		expect(viewAs(map, 'plans')).toBe(map);
	});
});

describe('words', () => {
	it('tells a cable as a sentence with ports and a tag', () => {
		expect(
			cableWords(
				line('x', 'a', 'b', { fromPort: 'Out 2', toPort: 'In 3', tag: 'white tag' }),
				'Desk',
				'Stagebox'
			)
		).toBe('Desk Out 2 to Stagebox In 3, white tag');
		expect(cableWords(line('x', 'a', 'b'), 'Desk', 'Stagebox')).toBe('Desk to Stagebox');
	});
	it('the text version carries the plugs from each side', () => {
		const rows = textVersion({
			boxes: [vb(box('a', 0, 'Desk')), vb(box('b', 200, 'Stagebox'))],
			lines: [line('l1', 'a', 'b', { fromPort: 'Out 2', toPort: 'In 3', tag: 'white tag' })]
		});
		expect(rows[0].to[0]).toMatchObject({ port: 'Out 2', otherPort: 'In 3', tag: 'white tag' });
		expect(rows[1].from[0]).toMatchObject({ port: 'In 3', otherPort: 'Out 2' });
	});
	it('rounds corners and keeps the ends', () => {
		const d = roundedPath(
			[
				{ x: 0, y: 0 },
				{ x: 100, y: 0 },
				{ x: 100, y: 100 }
			],
			10
		);
		expect(d.startsWith('M0 0')).toBe(true);
		expect(d).toContain('Q100 0 100 10');
		expect(d.endsWith('L100 100')).toBe(true);
	});
});

describe('suggest a change', () => {
	it('stores a suggestion against the map and part, and a leader marks it done', async () => {
		const r = await saveMap(db, 'Pat', '', input(), '');
		if (!r.ok) throw new Error('save failed');
		const sent = await sendFeedback(
			db,
			{ person: 'p1', name: 'Sam Example' },
			{ kind: 'idea', message: 'This cable moved to input 4', map: { id: r.id, part: 'lineaaa' } }
		);
		expect(sent.ok).toBe(true);
		const list = await mapSuggestions(db, r.id);
		expect(list).toHaveLength(1);
		expect(list[0]).toMatchObject({ who: 'Sam', part: 'lineaaa' });
		// Another map's id cannot close it.
		expect(await doneMapSuggestion(db, 'othermap', list[0].id, 'Pat')).toBe(false);
		expect(await doneMapSuggestion(db, r.id, list[0].id, 'Pat')).toBe(true);
		expect(await mapSuggestions(db, r.id)).toHaveLength(0);
		// The map itself never changed.
		expect((await getMap(db, r.id))?.updatedAt).toBe(r.updatedAt);
	});
});
