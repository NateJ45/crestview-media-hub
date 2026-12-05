// Booth map shapes: cleaning, line paths and the text version. Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	cleanMapInput,
	GRID,
	LINE_KIND_INFO,
	LINE_KINDS,
	linePath,
	parseMapJson,
	textVersion,
	type MapBox,
	type MapInput,
	type ViewBox
} from './gear-map';

const box = (id: string, x: number, y: number, label = id): MapBox => ({
	id,
	gearId: '',
	label,
	x,
	y,
	w: 160,
	h: 60,
	status: 'installed'
});
const base = (): MapInput => ({
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [box('deskaa', 40, 40, 'Desk'), box('stagebx', 400, 40, 'Stagebox')],
	lines: [
		{
			id: 'linea1',
			from: 'deskaa',
			to: 'stagebx',
			kind: 'audio',
			label: 'Ch 1-16',
			status: 'installed',
			fromPort: '',
			toPort: '',
			tag: ''
		}
	]
});

describe('cleanMapInput', () => {
	it('accepts a plain map and snaps to the grid', () => {
		const m = base();
		m.boxes[0].x = 47;
		m.boxes[0].y = 33;
		const r = cleanMapInput(m);
		expect(r.ok).toBe(true);
		if (r.ok) {
			expect(r.value.boxes[0].x % GRID).toBe(0);
			expect(r.value.boxes[0].y % GRID).toBe(0);
		}
	});

	it('keeps boxes inside the map', () => {
		const m = base();
		m.boxes[1].x = 5000;
		const r = cleanMapInput(m);
		expect(r.ok && r.value.boxes[1].x + r.value.boxes[1].w).toBeLessThanOrEqual(1200);
	});

	it('needs a name and a room', () => {
		const m = base();
		m.name = ' ';
		m.room = '';
		const r = cleanMapInput(m);
		expect(r.ok).toBe(false);
		if (!r.ok) expect(Object.keys(r.problems)).toEqual(['name', 'room']);
	});

	it('refuses a box with neither gear nor label, and a bad gear id', () => {
		const m = base();
		m.boxes[0].label = '';
		expect(cleanMapInput(m).ok).toBe(false);
		const n = base();
		n.boxes[0].gearId = 'not-an-id';
		expect(cleanMapInput(n).ok).toBe(false);
	});

	it('refuses lines to nowhere, to themselves, of a wrong kind or twice', () => {
		for (const edit of [
			(m: MapInput) => (m.lines[0].to = 'nobody1'),
			(m: MapInput) => (m.lines[0].to = 'deskaa'),
			(m: MapInput) => (m.lines[0].kind = 'steam' as never),
			(m: MapInput) => m.lines.push({ ...m.lines[0], id: 'lineb2' })
		]) {
			const m = base();
			edit(m);
			expect(cleanMapInput(m).ok).toBe(false);
		}
	});

	it('refuses an absurd size', () => {
		const m = base();
		m.width = 10;
		expect(cleanMapInput(m).ok).toBe(false);
	});
});

describe('line kinds', () => {
	it('are told apart by word and by dash, never colour alone', () => {
		const words = LINE_KINDS.map((k) => LINE_KIND_INFO[k].word);
		const dashes = LINE_KINDS.map((k) => LINE_KIND_INFO[k].dash);
		expect(new Set(words).size).toBe(LINE_KINDS.length);
		expect(new Set(dashes).size).toBe(LINE_KINDS.length);
	});
});

describe('linePath', () => {
	it('runs across when the boxes are side by side and ends on box edges', () => {
		const a = box('a', 0, 0);
		const b = box('b', 400, 120);
		const p = linePath(a, b);
		expect(p.points[0]).toEqual({ x: 160, y: 30 });
		expect(p.points.at(-1)).toEqual({ x: 400, y: 150 });
		// Orthogonal: every step changes one axis only.
		for (let i = 1; i < p.points.length; i++)
			expect(p.points[i].x === p.points[i - 1].x || p.points[i].y === p.points[i - 1].y).toBe(true);
	});

	it('runs down when the boxes are stacked', () => {
		const p = linePath(box('a', 0, 0), box('b', 0, 300));
		expect(p.points).toHaveLength(2);
		expect(p.d.startsWith('M80 60')).toBe(true);
	});
});

describe('textVersion', () => {
	it('lists what feeds each box and what it feeds', () => {
		const m = base();
		const view: ViewBox[] = m.boxes.map((b) => ({ ...b, gear: null, gone: false }));
		const t = textVersion({ boxes: view, lines: m.lines });
		expect(t[0].to.map((n) => n.name)).toEqual(['Stagebox']);
		expect(t[0].from).toEqual([]);
		expect(t[1].from.map((n) => `${n.name}/${n.kind}/${n.label}`)).toEqual(['Desk/audio/Ch 1-16']);
	});
});

describe('parseMapJson', () => {
	it('reads a well-formed map and refuses junk', () => {
		const ok = JSON.stringify({
			name: 'N',
			room: 'R',
			width: 400,
			height: 300,
			boxes: [{ id: 'bxa', gearId: '', label: 'A', x: 0, y: 0, w: 160, h: 60 }],
			lines: []
		});
		expect(parseMapJson(ok)?.boxes).toHaveLength(1);
		expect(parseMapJson('not json')).toBeNull();
		expect(parseMapJson('{"name":1}')).toBeNull();
		expect(parseMapJson('[]')).toBeNull();
	});
});
