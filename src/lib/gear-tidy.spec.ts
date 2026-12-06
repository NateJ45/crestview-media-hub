// Phase 4 of the booth map: Tidy, copy and starter layouts, "Find the fault", the cable schedule
// and a plan's parts list. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { cableRows, cablesCsv, csvField, csvFileName, partsCsv, partsList } from './gear-cables';
import {
	cleanMapInput,
	faultChecklist,
	GRID,
	type MapBox,
	type MapInput,
	type MapLine,
	type ViewBox
} from './gear-map';
import {
	copyLayout,
	crossingCount,
	MAP_STARTERS,
	starterLayout,
	tidyLayout,
	type Draft
} from './gear-map-edit';

const box = (id: string, x: number, y: number, extra: Partial<MapBox> = {}): MapBox => ({
	id,
	gearId: '',
	label: id,
	x,
	y,
	w: 160,
	h: 60,
	status: 'installed',
	...extra
});
const line = (id: string, from: string, to: string, extra: Partial<MapLine> = {}): MapLine => ({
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
const draft = (boxes: MapBox[], lines: MapLine[]): Draft => ({
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes,
	lines
});

/** Two sources, two middles, two outputs, wired so a scrambled layout crosses a lot. */
function scrambled(): Draft {
	return draft(
		[
			box('srca01', 40, 400),
			box('srcb01', 40, 40),
			box('midc01', 400, 40),
			box('midd01', 400, 400),
			box('outa01', 800, 400),
			box('outb01', 800, 40)
		],
		[
			line('line01', 'srca01', 'midc01'),
			line('line02', 'srcb01', 'midd01'),
			line('line03', 'midc01', 'outa01'),
			line('line04', 'midd01', 'outb01')
		]
	);
}

describe('tidyLayout', () => {
	it('puts sources on the left and outputs on the right, on the grid and inside the map', () => {
		const t = tidyLayout(scrambled());
		const at = (id: string) => t.boxes.find((b) => b.id === id)!;
		expect(at('srca01').x).toBeLessThan(at('midc01').x);
		expect(at('midc01').x).toBeLessThan(at('outa01').x);
		for (const b of t.boxes) {
			expect(b.x % GRID).toBe(0);
			expect(b.y % GRID).toBe(0);
			expect(b.x).toBeGreaterThanOrEqual(0);
			expect(b.x + b.w).toBeLessThanOrEqual(t.width);
			expect(b.y + b.h).toBeLessThanOrEqual(t.height);
		}
	});

	it('does not raise the crossings on a scrambled map, and clears these', () => {
		const before = scrambled();
		expect(crossingCount(before)).toBeGreaterThan(0);
		const t = tidyLayout(before);
		expect(crossingCount(t)).toBeLessThanOrEqual(crossingCount(before));
		expect(crossingCount(t)).toBe(0);
	});

	it('never overlaps two boxes', () => {
		const t = tidyLayout(scrambled());
		for (const a of t.boxes)
			for (const b of t.boxes)
				if (a.id < b.id)
					expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(
						true
					);
	});

	it('ends on a loop (a signal that comes back round) and on a line into its own box', () => {
		const d = draft(
			[box('loopa1', 40, 40), box('loopb1', 400, 40), box('loopc1', 40, 300)],
			[
				line('line01', 'loopa1', 'loopb1'),
				line('line02', 'loopb1', 'loopc1'),
				line('line03', 'loopc1', 'loopa1'),
				line('line04', 'loopa1', 'loopa1')
			]
		);
		const t = tidyLayout(d);
		expect(t.boxes).toHaveLength(3);
		expect(t.lines).toEqual(d.lines);
	});

	it('leaves a box with no line where it is, and steers the rest round it', () => {
		const d = draft(
			[box('srca01', 40, 40), box('outa01', 400, 400), box('labelz', 40, 40, { label: 'Notes' })],
			[line('line01', 'srca01', 'outa01')]
		);
		d.boxes[2] = box('labelz', 200, 200, { label: 'Notes' });
		const t = tidyLayout(d);
		const note = t.boxes.find((b) => b.id === 'labelz')!;
		expect([note.x, note.y]).toEqual([200, 200]);
		for (const b of t.boxes.filter((x) => x.id !== 'labelz'))
			expect(
				b.x + b.w + GRID <= note.x ||
					note.x + note.w + GRID <= b.x ||
					b.y + b.h + GRID <= note.y ||
					note.y + note.h + GRID <= b.y
			).toBe(true);
	});

	it('returns the same draft when nothing is wired, and changes no line', () => {
		const d = draft([box('lonely1', 100, 100)], []);
		expect(tidyLayout(d)).toBe(d);
		const s = scrambled();
		expect(tidyLayout(s).lines).toEqual(s.lines);
	});

	it('stays valid for the server', () => {
		const t = tidyLayout(scrambled());
		const input: MapInput = t;
		expect(cleanMapInput(input)).toMatchObject({ ok: true });
	});
});

describe('copyLayout and the starters', () => {
	const source = draft(
		[box('boxa01', 40, 40, { gearId: 'gearx1' }), box('boxb01', 400, 40, { gearId: 'geary2' })],
		[line('line01', 'boxa01', 'boxb01', { tag: 'Audio 1' })]
	);
	let n = 0;
	const newId = () => `copy${String(++n).padStart(3, '0')}`;

	it('brings boxes and lines over with new ids, joined to the new boxes', () => {
		n = 0;
		const c = copyLayout(
			source,
			() => true,
			() => '',
			newId
		);
		expect(c.boxes.map((b) => b.id)).toEqual(['copy001', 'copy002']);
		expect(c.lines[0].from).toBe('copy001');
		expect(c.lines[0].to).toBe('copy002');
		expect(c.lines[0].tag).toBe('Audio 1');
		expect(c.boxes[0].gearId).toBe('gearx1');
	});

	it('turns gear that is not in this room into a label box named for it', () => {
		n = 0;
		const c = copyLayout(
			source,
			(id) => id === 'gearx1',
			(id) => (id === 'geary2' ? 'Stream PC' : ''),
			newId
		);
		expect(c.boxes[0].gearId).toBe('gearx1');
		expect(c.boxes[1].gearId).toBe('');
		expect(c.boxes[1].label).toBe('Stream PC');
		expect(c.lines).toHaveLength(1);
	});

	it('changes nothing in the source', () => {
		const before = JSON.stringify(source);
		copyLayout(
			source,
			() => false,
			() => 'X'
		);
		expect(JSON.stringify(source)).toBe(before);
	});

	it('has two label-only starters that pass the server check', () => {
		for (const which of MAP_STARTERS) {
			const l = starterLayout(which);
			expect(l.boxes.every((b) => !b.gearId)).toBe(true);
			const r = cleanMapInput({ ...draft([], []), ...l });
			expect(r).toMatchObject({ ok: true });
		}
		expect(starterLayout('blank').boxes).toHaveLength(0);
		// Fresh ids each time: a box id is unique across every map.
		expect(starterLayout('small-room').boxes[0].id).not.toBe(
			starterLayout('small-room').boxes[0].id
		);
		expect(starterLayout('small-room').boxes.map((b) => b.label)).toContain('Stagebox');
		expect(starterLayout('stream-rack').boxes.map((b) => b.label)).toContain('Stream PC');
	});
});

describe('faultChecklist', () => {
	const vb = (id: string, extra: Partial<ViewBox> = {}): ViewBox => ({
		...box(id, 0, 0),
		gear: null,
		gone: false,
		...extra
	});
	const chain = {
		boxes: [
			vb('desk01', {
				gearId: 'gearx1',
				gear: { name: 'Desk', kind: 'desk', job: '', state: 'watch', photo: '' },
				faults: 2
			}),
			vb('stage1'),
			vb('pc0001', { label: 'Stream PC' }),
			vb('plan01', { status: 'planned', label: 'Planned extra' })
		],
		lines: [
			line('line01', 'stage1', 'desk01', { fromPort: 'Out 1', toPort: 'In 3', tag: 'Audio 1' }),
			line('line02', 'desk01', 'pc0001', { kind: 'video' }),
			line('line03', 'plan01', 'pc0001', { status: 'planned' })
		]
	};

	it('walks upstream from the box with no signal, nearest first, with the cable between', () => {
		const r = faultChecklist(chain, 'pc0001');
		expect(r.hops.map((h) => h.name)).toEqual(['Stream PC', 'Desk', 'stage1']);
		expect(r.hops[0].cable).toBeNull();
		expect(r.hops[1].cable?.kind).toBe('video');
		expect(r.hops[1].cable?.feeds).toBe('Stream PC');
		expect(r.hops[2].cable).toMatchObject({ port: 'Out 1', otherPort: 'In 3', tag: 'Audio 1' });
		expect(r.hops[1]).toMatchObject({ step: 2, state: 'watch', faults: 2, gearId: 'gearx1' });
		expect(r.sources).toEqual(['stage1']);
	});

	it('leaves planned parts out, and attaches a help card when one names the gear', () => {
		const r = faultChecklist(chain, 'pc0001', { gearx1: { slug: 'no-sound', title: 'No sound' } });
		expect(r.hops.some((h) => h.boxId === 'plan01')).toBe(false);
		expect(r.hops[1].card).toEqual({ slug: 'no-sound', title: 'No sound' });
		expect(r.hops[2].card).toBeNull();
	});

	it('ends on a loop and on a box that is not there', () => {
		const loop = {
			boxes: [vb('loopa1'), vb('loopb1')],
			lines: [line('line01', 'loopa1', 'loopb1'), line('line02', 'loopb1', 'loopa1')]
		};
		expect(faultChecklist(loop, 'loopa1').hops).toHaveLength(2);
		expect(faultChecklist(loop, 'missing').hops).toEqual([]);
	});

	it('walks each box of a splitting path once', () => {
		const two = {
			boxes: [vb('srca01'), vb('midb01'), vb('midc01'), vb('endd01')],
			lines: [
				line('line01', 'srca01', 'midb01'),
				line('line02', 'srca01', 'midc01'),
				line('line03', 'midb01', 'endd01'),
				line('line04', 'midc01', 'endd01')
			]
		};
		const r = faultChecklist(two, 'endd01');
		expect(r.hops.map((h) => h.boxId).sort()).toEqual(['endd01', 'midb01', 'midc01', 'srca01']);
	});
});

describe('the cable schedule', () => {
	const map = {
		boxes: [box('desk01', 0, 0, { label: 'Desk' }), box('stage1', 0, 0, { label: 'Stagebox' })],
		lines: [
			line('line01', 'stage1', 'desk01', { tag: 'Audio 10', channels: 16, label: 'Snake' }),
			line('line02', 'stage1', 'desk01', { tag: 'Audio 2' }),
			line('line03', 'desk01', 'stage1', { kind: 'video', tag: 'Video 1', display: 'jump' })
		]
	};
	it('lists every line, by kind then tag in number order', () => {
		const rows = cableRows(map);
		expect(rows.map((r) => r.tag)).toEqual(['Audio 2', 'Audio 10', 'Video 1']);
		expect(rows[1]).toMatchObject({
			from: 'Stagebox',
			to: 'Desk',
			channels: 16,
			kindWord: 'Audio'
		});
		expect(rows[2].display).toBe('Jump tags');
	});
	it('writes plain CSV with a header and no formulas', () => {
		const csv = cablesCsv(cableRows(map));
		expect(csv.split('\r\n')[0]).toBe(
			'Tag,From,From port,To,To port,Kind,Label,Channels,Status,Display'
		);
		expect(csv).toContain('Audio 10,Stagebox,,Desk,,Audio,Snake,16,Installed,Line');
		expect(csvField('=SUM(A1)')).toBe("'=SUM(A1)");
		expect(csvField('a, "b"')).toBe('"a, ""b"""');
	});
	it('names the file from the map, letters and dashes only', () => {
		expect(csvFileName('Main Sanctuary', 'cable schedule')).toBe(
			'main-sanctuary-cable-schedule.csv'
		);
		expect(csvFileName('../../x', 'cables')).not.toContain('/');
	});
});

describe('the parts list', () => {
	const map = {
		boxes: [
			box('desk01', 0, 0, { label: 'Desk' }),
			box('newsw1', 0, 0, { label: 'Switcher', status: 'planned', planId: 'plan01' }),
			box('othrsw', 0, 0, { label: 'Other', status: 'planned', planId: 'plan02' })
		],
		lines: [
			line('line01', 'desk01', 'newsw1', { status: 'planned', planId: 'plan01', toPort: 'In 1' }),
			line('line02', 'desk01', 'newsw1', {
				status: 'planned',
				planId: 'plan01',
				kind: 'video',
				channels: 4
			}),
			line('line03', 'desk01', 'othrsw', { status: 'planned', planId: 'plan02' })
		]
	};
	it('counts the plan own boxes and cables by kind, with ports', () => {
		const p = partsList(map, 'plan01');
		expect(p.boxes).toHaveLength(1);
		expect(p.boxes[0]).toMatchObject({ name: 'Switcher', kind: 'Label' });
		expect(p.boxes[0].ports).toBe('In 1, 1 cable');
		expect(p.cables).toEqual([
			{ kind: 'audio', kindWord: 'Audio', count: 1, channels: 1 },
			{ kind: 'video', kindWord: 'Video', count: 1, channels: 4 }
		]);
	});
	it('has no price or cost column', () => {
		const csv = partsCsv(partsList(map, 'plan01'));
		expect(csv.toLowerCase()).not.toMatch(/price|cost|\$/);
		expect(csv.split('\r\n')[0]).toBe('Part,Name,Kind,Ports or cables needed,Count,Channels');
	});
});
