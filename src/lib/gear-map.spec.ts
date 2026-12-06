// Booth map shapes: cleaning, line paths and the text version. Placeholder names only.
import { describe, expect, it } from 'vitest';
import {
	cleanMapInput,
	GRID,
	LINE_KIND_INFO,
	LINE_KINDS,
	kindAfterPortPick,
	linePath,
	lineWords,
	portNamed,
	mapChecks,
	PORT_HEAD,
	PORT_ROW,
	rectsHit,
	routeLines,
	socketFor,
	socketsOf,
	strokeFor,
	textRect,
	parseMapJson,
	textVersion,
	withPorts,
	type GearPort,
	type MapBox,
	type MapLine,
	type PlacedText,
	type Point,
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

describe('ports on boxes (Phase 3)', () => {
	const gp = (
		name: string,
		dir: GearPort['dir'] = 'in',
		kind: GearPort['kind'] = 'audio'
	): GearPort => ({
		id: `p${name.replace(/\W/g, '')}aa`.toLowerCase(),
		name,
		dir,
		kind
	});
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
	const gbox = (id: string, x: number, y: number, gearId = 'abcdef'): MapBox => ({
		...box(id, x, y, id),
		gearId
	});

	it('puts inputs on the left and outputs on the right, one row each, on the grid', () => {
		const s = socketsOf([gp('Ch 1'), gp('Ch 2'), gp('Main', 'out'), gp('Jack', 'both')]);
		expect(s.filter((x) => x.side === 'l').map((x) => x.port.name)).toEqual([
			'Ch 1',
			'Ch 2',
			'Jack'
		]);
		expect(s.filter((x) => x.side === 'r').map((x) => x.port.name)).toEqual(['Main']);
		expect(s[0].y).toBe(PORT_HEAD + PORT_ROW / 2);
		expect(s[1].y - s[0].y).toBe(PORT_ROW);
	});

	it('grows a box to fit its sockets and keeps the grid; a box without ports is as it was', () => {
		const ports = Array.from({ length: 16 }, (_, i) => gp(`Ch ${i + 1}`));
		const [grown, plain] = withPorts([gbox('deskaa', 40, 40), box('plainb', 400, 40)], (b) =>
			b.id === 'deskaa' ? ports : undefined
		);
		expect(grown.h % GRID).toBe(0);
		expect(grown.h).toBeGreaterThanOrEqual(PORT_HEAD + 16 * PORT_ROW);
		expect(grown.head).toBe(PORT_HEAD);
		expect(plain.h).toBe(60);
		expect(plain.sockets).toEqual([]);
		expect(plain.head).toBe(60);
	});

	it('attaches a line at the row of the port it names, on the right edge for an output', () => {
		const [a, b] = withPorts(
			[gbox('deskaa', 40, 40, 'abcdef'), gbox('stagebx', 480, 40, 'ghjkmn')],
			(x) =>
				x.id === 'deskaa'
					? [gp('Ch 1'), gp('Main L', 'out'), gp('Main R', 'out')]
					: [gp('In 1'), gp('In 2')]
		);
		const l = ln('linea1', 'deskaa', 'stagebx', { fromPort: 'main r', toPort: 'In 2' });
		const r = routeLines([a, b], [l]).get('linea1')!;
		const outRow = a.sockets.find((s) => s.port.name === 'Main R')!;
		const inRow = b.sockets.find((s) => s.port.name === 'In 2')!;
		expect(r.ends.from).toEqual({ x: a.x + a.w, y: a.y + outRow.y });
		expect(r.ends.to).toEqual({ x: b.x, y: b.y + inRow.y });
		// It leaves straight out of the edge and arrives straight in.
		expect(r.points[1].y).toBe(r.points[0].y);
		expect(r.points[r.points.length - 2].y).toBe(r.points[r.points.length - 1].y);
	});

	it('a line whose port words match nothing falls back to the side as before', () => {
		const [a, b] = withPorts([gbox('deskaa', 40, 40), gbox('stagebx', 480, 40, 'ghjkmn')], () => [
			gp('Ch 1')
		]);
		const free = routeLines([a, b], [ln('linea1', 'deskaa', 'stagebx', { fromPort: 'Out 9' })]);
		const plain = routeLines(
			[box('deskaa', 40, 40), box('stagebx', 480, 40)],
			[ln('linea1', 'deskaa', 'stagebx', { fromPort: 'Out 9' })]
		);
		expect(free.get('linea1')!.ends.from.x).toBe(plain.get('linea1')!.ends.from.x);
	});

	it('picks the output socket for a from end and the input for a to end when names are shared', () => {
		const s = socketsOf([gp('Link', 'out'), gp('Link', 'in')]);
		expect(socketFor(s, 'link', 'from')!.side).toBe('r');
		expect(socketFor(s, 'LINK', 'to')!.side).toBe('l');
		expect(socketFor(s, '', 'to')).toBeUndefined();
	});

	it('jump lines leave from the socket too', () => {
		const [a, b] = withPorts([gbox('deskaa', 40, 40), gbox('stagebx', 480, 40, 'ghjkmn')], (x) =>
			x.id === 'deskaa' ? [gp('Main', 'out')] : []
		);
		const r = routeLines(
			[a, b],
			[ln('linea1', 'deskaa', 'stagebx', { fromPort: 'Main', display: 'jump' })]
		);
		expect(r.get('linea1')!.ends.from.y).toBe(a.y + a.sockets[0].y);
	});
});

describe('mapChecks', () => {
	const lnx = (id: string, from: string, to: string, extra: Partial<MapLine> = {}): MapLine => ({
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
	const gb = (id: string, x: number, gearId: string, extra: Partial<MapBox> = {}): MapBox => ({
		...box(id, x, 40, id),
		gearId,
		label: '',
		...extra
	});
	const port = (
		name: string,
		dir: GearPort['dir'],
		kind: GearPort['kind'] = 'audio'
	): GearPort => ({
		id: `pp${name.replace(/\W/g, '')}`.toLowerCase().padEnd(6, 'x'),
		name,
		dir,
		kind
	});
	const ports: Record<string, GearPort[]> = {
		abcdef: [port('Main', 'out'), port('Ch 1', 'in')],
		ghjkmn: [port('In 1', 'in'), port('Video out', 'out', 'video')]
	};
	const boxes = [gb('deskaa', 40, 'abcdef'), gb('stagebx', 400, 'ghjkmn')];
	const rules = (m: { boxes: MapBox[]; lines: MapLine[] }, p = ports) =>
		mapChecks(m, p).map((c) => c.rule);

	it('is quiet on a tidy map', () => {
		expect(
			mapChecks(
				{
					boxes,
					lines: [lnx('line01', 'deskaa', 'stagebx', { fromPort: 'Main', toPort: 'In 1' })]
				},
				ports
			)
		).toEqual([]);
	});

	it('finds a line whose kind differs from its port', () => {
		const c = mapChecks(
			{ boxes, lines: [lnx('line01', 'deskaa', 'stagebx', { kind: 'video', fromPort: 'Main' })] },
			ports
		);
		expect(c).toHaveLength(1);
		expect(c[0]).toMatchObject({ rule: 'kind', line: 'line01' });
		expect(c[0].text).toContain('Audio port');
		expect(c[0].text).toContain('Video');
	});

	it('finds two lines into one input port, but not one each', () => {
		const three = [...boxes, gb('thirdbx', 40, 'abcdef', { y: 300 })];
		const two = [
			lnx('line01', 'deskaa', 'stagebx', { toPort: 'In 1' }),
			lnx('line02', 'thirdbx', 'stagebx', { toPort: 'in  1' })
		];
		expect(rules({ boxes: three, lines: two })).toContain('shared-input');
		two[1] = { ...two[1], toPort: 'In 2' };
		expect(rules({ boxes: three, lines: two })).not.toContain('shared-input');
	});

	it('finds a port name the device does not have, only for a device that lists ports', () => {
		const l = lnx('line01', 'deskaa', 'stagebx', { fromPort: 'Out 9' });
		const c = mapChecks({ boxes, lines: [l] }, ports);
		expect(c.find((x) => x.rule === 'unknown-port')?.text).toContain('Out 9');
		expect(rules({ boxes, lines: [l] }, {})).not.toContain('unknown-port');
	});

	it('finds a box with nothing in or out, and offers Show it for the box', () => {
		const c = mapChecks({ boxes, lines: [] }, ports);
		expect(c.filter((x) => x.rule === 'lonely').map((x) => x.box)).toEqual(['deskaa', 'stagebx']);
	});

	it('finds a planned part with no plan, but not one with a plan', () => {
		const planned = [gb('deskaa', 40, 'abcdef', { status: 'planned' }), boxes[1]];
		const l = lnx('line01', 'deskaa', 'stagebx');
		expect(rules({ boxes: planned, lines: [l] })).toContain('no-plan');
		planned[0] = { ...planned[0], planId: 'plan01' };
		expect(rules({ boxes: planned, lines: [l] })).not.toContain('no-plan');
		const pl = { ...l, status: 'planned' as const };
		expect(rules({ boxes, lines: [pl] })).toContain('no-plan');
	});

	it('finds a line with no tag when others of its kind have one', () => {
		const lines = [
			lnx('line01', 'deskaa', 'stagebx', { tag: 'Audio 1' }),
			lnx('line02', 'deskaa', 'stagebx'),
			lnx('line03', 'deskaa', 'stagebx', { kind: 'video' })
		];
		const c = mapChecks({ boxes, lines }, {}).filter((x) => x.rule === 'untagged');
		expect(c.map((x) => x.line)).toEqual(['line02']);
	});
});

describe('routeLines: a source to the right of its target', () => {
	const gp = (name: string, dir: GearPort['dir'] = 'in'): GearPort => ({
		id: `p${name.replace(/\W/g, '')}aa`.toLowerCase(),
		name,
		dir,
		kind: 'video'
	});
	const gb = (id: string, x: number, y: number): MapBox => ({
		...box(id, x, y, id),
		gearId: 'abcdef'
	});
	const line = (extra: Partial<MapLine>): MapLine => ({
		id: 'line01',
		from: 'cameraa',
		to: 'deskaaa',
		kind: 'video',
		label: '',
		status: 'installed',
		fromPort: 'SDI out',
		toPort: 'Ch 1',
		tag: '',
		...extra
	});
	const cuts = (a: Point, b: Point, r: MapBox) =>
		Math.min(a.x, b.x) < r.x + r.w &&
		Math.max(a.x, b.x) > r.x &&
		Math.min(a.y, b.y) < r.y + r.h &&
		Math.max(a.y, b.y) > r.y;

	for (const [name, camY] of [
		['level', 40],
		['lower', 400],
		['higher', -300]
	] as const) {
		it(`goes around both boxes with the camera right of the desk (${name})`, () => {
			const [desk, cam] = withPorts([gb('deskaaa', 40, 40), gb('cameraa', 400, camY)], (b) =>
				b.id === 'deskaaa' ? [gp('Ch 1'), gp('Ch 2')] : [gp('SDI out', 'out')]
			);
			const r = routeLines([desk, cam], [line({})]).get('line01')!;
			const pts = r.points;
			// Leaves rightwards from the out port, arrives rightwards at the in port.
			expect(pts[1].y).toBe(pts[0].y);
			expect(pts[1].x).toBeGreaterThan(pts[0].x);
			expect(r.ends.from.x).toBe(cam.x + cam.w);
			expect(pts[pts.length - 2].y).toBe(pts[pts.length - 1].y);
			expect(pts[pts.length - 2].x).toBeLessThan(pts[pts.length - 1].x);
			expect(r.ends.to.x).toBe(desk.x);
			// No run goes through either box.
			for (let i = 1; i < pts.length - 2; i++) {
				expect(cuts(pts[i], pts[i + 1], desk)).toBe(false);
				expect(cuts(pts[i], pts[i + 1], cam)).toBe(false);
			}
			expect(cuts(pts[0], pts[1], desk)).toBe(false);
			expect(cuts(pts[pts.length - 2], pts[pts.length - 1], cam)).toBe(false);
		});
	}

	it('keeps the plain path when it already clears the boxes', () => {
		const [desk, cam] = withPorts([gb('deskaaa', 480, 40), gb('cameraa', 40, 40)], (b) =>
			b.id === 'deskaaa' ? [gp('Ch 1')] : [gp('SDI out', 'out')]
		);
		const r = routeLines([desk, cam], [line({})]).get('line01')!;
		expect(r.points.length).toBeLessThanOrEqual(4);
	});
});

describe('kindAfterPortPick', () => {
	const port = (kind: GearPort['kind'], dir: GearPort['dir'] = 'out'): GearPort => ({
		id: 'pxaaaaaa',
		name: 'SDI out',
		dir,
		kind
	});
	it('takes the port kind while the type is the default', () => {
		expect(kindAfterPortPick('audio', false, port('video'), undefined)).toBe('video');
	});
	it('never overwrites a type set by hand', () => {
		expect(kindAfterPortPick('audio', true, port('video'), port('video', 'in'))).toBe('audio');
	});
	it('changes a non-default type only when the other end agrees', () => {
		expect(kindAfterPortPick('network', false, port('video'), undefined)).toBe('network');
		expect(kindAfterPortPick('network', false, port('video'), port('video', 'in'))).toBe('video');
		expect(kindAfterPortPick('network', false, port('video'), port('audio', 'in'))).toBe('network');
	});
	it('finds a port by name, going the right way when a name repeats', () => {
		const ports = [port('audio', 'in'), { ...port('video'), name: 'sdi  OUT' }];
		expect(portNamed(ports, 'SDI out', 'from')?.kind).toBe('video');
		expect(portNamed(ports, 'SDI out', 'to')?.kind).toBe('audio');
		expect(portNamed(ports, 'Nope', 'to')).toBeUndefined();
	});
});
