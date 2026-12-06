// Booth map shapes: cleaning, line paths and the text version. Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	cleanMapInput,
	GRID,
	LINE_KIND_INFO,
	LINE_KINDS,
	linePath,
	lineWords,
	rectsHit,
	routeLines,
	strokeFor,
	textRect,
	parseMapJson,
	textVersion,
	type MapBox,
	type MapLine,
	type PlacedText,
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

describe('routeLines: lines that read clearly', () => {
	const ln = (id: string, from: string, to: string, extra: Partial<MapLine> = {}): MapLine => ({
		id,
		from,
		to,
		kind: 'audio',
		label: '',
		status: 'installed',
		fromPort: '',
		toPort: '',
		tag: '',
		...extra
	});

	/** Eight lines from eight boxes in a column into one box on the right. */
	const crowd = () => {
		const boxes = [
			box('hubbox', 600, 300, 'Mixer'),
			...Array.from({ length: 8 }, (_, i) => box(`srcbx${i}`, 40, 20 + i * 80, `Source ${i}`))
		];
		const lines = Array.from({ length: 8 }, (_, i) =>
			ln(`crowd${i}`, `srcbx${i}`, 'hubbox', { label: `Ch ${i * 2 + 1}-${i * 2 + 2}` })
		);
		return { boxes, lines };
	};

	it('spreads lines that share a box side, in order of the far box so they do not cross', () => {
		const { boxes, lines } = crowd();
		const r = routeLines(boxes, lines);
		const ends = lines.map((l) => r.get(l.id)!.ends.to);
		expect(new Set(ends.map((p) => p.y)).size).toBe(8);
		expect(ends.every((p) => p.x === 600)).toBe(true);
		const ys = ends.map((p) => p.y);
		expect(ys).toEqual([...ys].sort((a, b) => a - b));
		expect(ys[0]).toBeGreaterThan(300);
		expect(ys[7]).toBeLessThan(360);
	});

	it('leaves a lone line at the middle of its side, as before', () => {
		const a = box('aaaaaa', 40, 40);
		const b = box('bbbbbb', 400, 40);
		const r = routeLines([a, b], [ln('lone01', 'aaaaaa', 'bbbbbb')]).get('lone01')!;
		expect(r.points).toEqual(linePath(a, b).points);
	});

	it('puts no two labels on top of each other, or on a box, on a crowded map', () => {
		const { boxes, lines } = crowd();
		const r = routeLines(boxes, lines);
		const placed = lines.map((l) => r.get(l.id)!.label).filter((t): t is PlacedText => !!t);
		expect(placed.length).toBeGreaterThanOrEqual(6);
		const rects = placed.map(textRect);
		for (let i = 0; i < rects.length; i++) {
			for (let j = i + 1; j < rects.length; j++) expect(rectsHit(rects[i], rects[j])).toBe(false);
			for (const b of boxes)
				expect(rectsHit(rects[i], { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h })).toBe(false);
		}
	});

	it('prefers a horizontal run, just above the line', () => {
		const a = box('aaaaaa', 40, 40);
		const b = box('bbbbbb', 500, 200);
		const r = routeLines([a, b], [ln('lab001', 'aaaaaa', 'bbbbbb', { label: 'Program' })]).get(
			'lab001'
		)!;
		expect(r.label?.anchor).toBe('middle');
		const horizontal = r.points
			.slice(1)
			.some((p, i) => p.y === r.points[i].y && p.y - 6 === r.label!.y);
		expect(horizontal).toBe(true);
	});

	it('steps parallel middle runs apart into lanes', () => {
		const boxes = [
			box('aaaaaa', 40, 40),
			box('cccccc', 40, 300),
			box('bbbbbb', 500, 40),
			box('dddddd', 500, 300)
		];
		const lines = [ln('lane01', 'aaaaaa', 'dddddd'), ln('lane02', 'cccccc', 'bbbbbb')];
		const r = routeLines(boxes, lines);
		const mid = (id: string) => r.get(id)!.points[1].x;
		expect(mid('lane01')).not.toBe(mid('lane02'));
	});

	it('draws a jump line as two stubs ending in tags, and keeps its ends on the boxes', () => {
		const a = box('aaaaaa', 40, 40, 'Desk');
		const b = box('bbbbbb', 600, 40, 'Router');
		const r = routeLines([a, b], [ln('jump01', 'aaaaaa', 'bbbbbb', { display: 'jump' })]).get(
			'jump01'
		)!;
		expect(r.jump?.from.text).toBe('to Router');
		expect(r.jump?.to.text).toBe('from Desk');
		expect(r.d.match(/M/g)).toHaveLength(2);
		expect(r.ends.from.x).toBe(200);
		expect(r.ends.to.x).toBe(600);
		expect(r.label).toBeNull();
	});

	it('marks a bundle with its channel count and a thicker stroke', () => {
		const a = box('aaaaaa', 40, 40);
		const b = box('bbbbbb', 500, 40);
		const r = routeLines(
			[a, b],
			[ln('bund01', 'aaaaaa', 'bbbbbb', { channels: 16, label: 'Snake' })]
		).get('bund01')!;
		expect(r.label?.text).toContain('16 ch');
		expect(r.width).toBeGreaterThan(strokeFor(1));
		expect(lineWords('audio', 'Snake', 16)).toBe('Audio, Snake, 16 channels');
		expect(lineWords('audio', '', 1)).toBe('Audio');
	});

	it('says the bundle and the jump in the text version', () => {
		const m = base();
		m.lines[0] = { ...m.lines[0], channels: 16, display: 'jump' };
		const t = textVersion({ boxes: m.boxes as ViewBox[], lines: m.lines });
		expect(t[0].to[0].channels).toBe(16);
		expect(t[0].to[0].display).toBe('jump');
	});

	it('cleans and refuses the new line fields', () => {
		const ok = base();
		ok.lines[0] = { ...ok.lines[0], channels: 24, display: 'jump' };
		const c = cleanMapInput(ok);
		expect(c.ok && c.value.lines[0]).toMatchObject({ channels: 24, display: 'jump' });
		const plain = cleanMapInput(base());
		expect(plain.ok && plain.value.lines[0]).toMatchObject({ channels: 1, display: 'line' });
		for (const bad of [
			{ channels: 0 },
			{ channels: 129 },
			{ channels: 1.5 },
			{ display: 'wire' }
		]) {
			const m = base();
			m.lines[0] = { ...m.lines[0], ...bad } as MapLine;
			expect(cleanMapInput(m).ok).toBe(false);
		}
	});
});
