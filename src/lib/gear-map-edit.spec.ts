// Booth map editor steps. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { cleanMapInput, GRID, MAP_LIMITS, type LineKind } from './gear-map';
import {
	addBox,
	addLine,
	alignBoxes,
	boxAt,
	boxesIn,
	distributeBoxes,
	emptyHistory,
	moveBoxesBy,
	moveBoxTo,
	nudgeBox,
	nudgeBoxes,
	numberCables,
	push,
	reconnectLine,
	redo,
	removeBox,
	removeBoxes,
	resizeBox,
	reverseLine,
	sameDraft,
	setBoxLabel,
	undo,
	updateLine,
	type Draft
} from './gear-map-edit';

const empty = (): Draft => ({
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [],
	lines: []
});
function two() {
	let d = empty();
	const a = addBox(d, { label: 'Desk' }, 'boxaaa')!;
	const b = addBox(a.draft, { label: 'Stagebox' }, 'boxbbb')!;
	d = b.draft;
	return d;
}

describe('addBox', () => {
	it('puts each new box in a free spot on the grid, apart from the others', () => {
		const d = two();
		const [a, b] = d.boxes;
		expect(a.x % GRID).toBe(0);
		expect(a.y % GRID).toBe(0);
		expect(a.x === b.x && a.y === b.y).toBe(false);
		expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
	});
	it('refuses an empty box and a second box for the same gear item', () => {
		expect(addBox(empty(), { label: '  ' })).toBeNull();
		const d = addBox(empty(), { gearId: 'abc234' }, 'boxaaa')!.draft;
		expect(addBox(d, { gearId: 'abc234' })).toBeNull();
	});
	it('stops at the limit', () => {
		let d = empty();
		for (let i = 0; i < MAP_LIMITS.boxes; i++)
			d = addBox(d, { label: `L${i}` }, `box${i}xxx`)!.draft;
		expect(addBox(d, { label: 'one more' })).toBeNull();
	});
	it('makes drafts the server accepts', () => {
		const d = two();
		const l = addLine(d, 'boxaaa', 'boxbbb', 'audio', 'Ch 1-16', 'lineaaa')!.draft;
		expect(cleanMapInput(l).ok).toBe(true);
	});
});

describe('moving', () => {
	it('snaps and stays inside the map', () => {
		const d = two();
		const m = moveBoxTo(d, 'boxaaa', 53, -40);
		expect(m.boxes[0].x % GRID).toBe(0);
		expect(m.boxes[0].y).toBe(0);
		const far = moveBoxTo(d, 'boxaaa', 99999, 99999);
		expect(far.boxes[0].x + far.boxes[0].w).toBeLessThanOrEqual(1200);
		expect(far.boxes[0].y + far.boxes[0].h).toBeLessThanOrEqual(800);
	});
	it('moves one grid step with the keys', () => {
		const d = two();
		const m = nudgeBox(d, 'boxaaa', 1, 0);
		expect(m.boxes[0].x - d.boxes[0].x).toBe(GRID);
		expect(nudgeBox(d, 'nobody', 1, 0)).toBe(d);
	});
	it('widens within the limits', () => {
		const d = two();
		expect(resizeBox(d, 'boxaaa', 2).boxes[0].w).toBe(d.boxes[0].w + 2 * GRID);
		expect(resizeBox(d, 'boxaaa', -99).boxes[0].w).toBe(MAP_LIMITS.minBox);
	});
	it('edits a label but never the name of a gear box', () => {
		const g = addBox(empty(), { gearId: 'abc234' }, 'boxaaa')!.draft;
		expect(setBoxLabel(g, 'boxaaa', 'Sneaky').boxes[0].label).toBe('');
		expect(setBoxLabel(two(), 'boxaaa', 'Mixer').boxes[0].label).toBe('Mixer');
	});
});

describe('lines', () => {
	it('connects two boxes once per kind and never a box to itself', () => {
		const d = two();
		const a = addLine(d, 'boxaaa', 'boxbbb', 'audio', '', 'lineaaa')!;
		expect(addLine(a.draft, 'boxaaa', 'boxbbb', 'audio', '')).toBeNull();
		expect(addLine(a.draft, 'boxaaa', 'boxbbb', 'video', '')).not.toBeNull();
		expect(addLine(d, 'boxaaa', 'boxaaa', 'audio', '')).toBeNull();
		expect(addLine(d, 'boxaaa', 'nobody1', 'audio', '')).toBeNull();
	});
	it('turns a line round', () => {
		const a = addLine(two(), 'boxaaa', 'boxbbb', 'audio', '', 'lineaaa')!.draft;
		const r = reverseLine(a, 'lineaaa').lines[0];
		expect([r.from, r.to]).toEqual(['boxbbb', 'boxaaa']);
	});
	it('removes a box together with its lines', () => {
		const a = addLine(two(), 'boxaaa', 'boxbbb', 'audio', '', 'lineaaa')!.draft;
		const r = removeBox(a, 'boxbbb');
		expect(r.boxes.map((b) => b.id)).toEqual(['boxaaa']);
		expect(r.lines).toEqual([]);
	});
});

describe('hit test and undo', () => {
	it('finds the box under a point', () => {
		const d = two();
		const b = d.boxes[0];
		expect(boxAt(d, b.x + 5, b.y + 5)?.id).toBe('boxaaa');
		expect(boxAt(d, 1190, 790)).toBeNull();
	});
	it('steps back one change at a time', () => {
		const d0 = two();
		const d1 = nudgeBox(d0, 'boxaaa', 1, 0);
		let h = push(emptyHistory(), d0);
		h = push(h, d1);
		const u = undo(h)!;
		expect(sameDraft(u.draft, d1)).toBe(true);
		expect(sameDraft(undo(u.history)!.draft, d0)).toBe(true);
		expect(undo(emptyHistory())).toBeNull();
	});
});

/** Three boxes of different sizes and spots, written out so the numbers are easy to check. */
function three(): Draft {
	const box = (id: string, x: number, y: number, w = 160, h = 60) => ({
		id,
		gearId: '',
		label: id,
		x,
		y,
		w,
		h,
		status: 'installed' as const
	});
	return {
		...empty(),
		boxes: [box('boxaaa', 100, 100), box('boxbbb', 400, 200, 200, 80), box('boxccc', 1000, 600)]
	};
}
const ids = ['boxaaa', 'boxbbb', 'boxccc'];
const pos = (d: Draft, id: string) => {
	const b = d.boxes.find((x) => x.id === id)!;
	return { x: b.x, y: b.y };
};

describe('group move', () => {
	it('moves every picked box by the same step and leaves the rest', () => {
		const d = nudgeBoxes(three(), ['boxaaa', 'boxbbb'], 2, 1);
		expect(pos(d, 'boxaaa')).toEqual({ x: 100 + 2 * GRID, y: 100 + GRID });
		expect(pos(d, 'boxbbb')).toEqual({ x: 400 + 2 * GRID, y: 200 + GRID });
		expect(pos(d, 'boxccc')).toEqual({ x: 1000, y: 600 });
	});
	it('keeps the whole group inside the map without squashing it', () => {
		const d = moveBoxesBy(three(), ids, -9999, 9999);
		expect(pos(d, 'boxaaa').x).toBe(0);
		expect(pos(d, 'boxccc').y).toBe(800 - 60);
		// The gaps between boxes are unchanged.
		expect(pos(d, 'boxbbb').x - pos(d, 'boxaaa').x).toBe(300);
		expect(pos(d, 'boxccc').y - pos(d, 'boxaaa').y).toBe(500);
	});
	it('snaps on drop but follows the pointer freely while dragging', () => {
		expect(pos(moveBoxesBy(three(), ['boxaaa'], 13, 0), 'boxaaa').x).toBe(100 + 20);
		expect(pos(moveBoxesBy(three(), ['boxaaa'], 13, 0, false), 'boxaaa').x).toBe(113);
	});
	it('takes a group off the map with its lines', () => {
		const l = addLine(three(), 'boxaaa', 'boxccc', 'audio', '', 'lineaaa')!.draft;
		const r = removeBoxes(l, ['boxaaa', 'boxbbb']);
		expect(r.boxes.map((b) => b.id)).toEqual(['boxccc']);
		expect(r.lines).toEqual([]);
	});
	it('finds the boxes a selection rectangle touches', () => {
		expect(boxesIn(three(), { x: 90, y: 90, w: 400, h: 150 }).sort()).toEqual(['boxaaa', 'boxbbb']);
		expect(boxesIn(three(), { x: 700, y: 0, w: 50, h: 50 })).toEqual([]);
	});
});

describe('align', () => {
	it('lines up on the left, centre and right of the group', () => {
		const left = alignBoxes(three(), ids, 'left');
		expect(ids.map((i) => pos(left, i).x)).toEqual([100, 100, 100]);
		const right = alignBoxes(three(), ids, 'right');
		// The group's right edge is 1160; each box ends there.
		expect(right.boxes.map((b) => b.x + b.w)).toEqual([1160, 1160, 1160]);
		const centre = alignBoxes(three(), ids, 'center');
		// Centre of 100..1160 is 630; the 160 wide boxes start at 550, the 200 wide at 530.
		expect(ids.map((i) => pos(centre, i).x)).toEqual([560, 540, 560]);
	});
	it('lines up on the top, middle and bottom of the group', () => {
		const top = alignBoxes(three(), ids, 'top');
		expect(ids.map((i) => pos(top, i).y)).toEqual([100, 100, 100]);
		const bottom = alignBoxes(three(), ids, 'bottom');
		expect(bottom.boxes.map((b) => b.y + b.h)).toEqual([660, 660, 660]);
		// Middle of 100..660 is 380: 60 high boxes start at 350 (snaps to 360), the 80 high at 340.
		const middle = alignBoxes(three(), ids, 'middle');
		expect(ids.map((i) => pos(middle, i).y)).toEqual([360, 340, 360]);
	});
	it('puts every result on the grid and needs two boxes', () => {
		for (const edge of ['left', 'center', 'right', 'top', 'middle', 'bottom'] as const) {
			const d = alignBoxes(three(), ids, edge);
			expect(d.boxes.every((b) => b.x % GRID === 0 && b.y % GRID === 0)).toBe(true);
		}
		const one = three();
		expect(alignBoxes(one, ['boxaaa'], 'left')).toBe(one);
	});
});

describe('distribute', () => {
	it('spaces three boxes evenly across, keeping the two outer ones', () => {
		const d = distributeBoxes(three(), ids, 'x');
		// Span 100..1160 holds 160 + 200 + 160 of box, so two gaps of 270 each.
		expect(pos(d, 'boxaaa').x).toBe(100);
		// The middle one would start at 530, which snaps to the grid at 540.
		expect(pos(d, 'boxbbb').x).toBe(540);
		expect(pos(d, 'boxccc').x).toBe(1000);
	});
	it('spaces three boxes evenly down', () => {
		const d = distributeBoxes(three(), ids, 'y');
		// Span 100..660 holds 60 + 80 + 60, so two gaps of 180: the middle one starts at 340.
		expect(pos(d, 'boxaaa').y).toBe(100);
		expect(pos(d, 'boxbbb').y).toBe(340);
		expect(pos(d, 'boxccc').y).toBe(600);
	});
	it('needs three boxes', () => {
		const d = three();
		expect(distributeBoxes(d, ['boxaaa', 'boxbbb'], 'x')).toBe(d);
	});
});

describe('reconnecting a line', () => {
	it('moves one end onto another box', () => {
		const l = addLine(three(), 'boxaaa', 'boxbbb', 'audio', '', 'lineaaa')!.draft;
		const r = reconnectLine(l, 'lineaaa', 'to', 'boxccc')!;
		expect([r.lines[0].from, r.lines[0].to]).toEqual(['boxaaa', 'boxccc']);
	});
	it('refuses the other end, no change, a missing box and a repeat', () => {
		let l = addLine(three(), 'boxaaa', 'boxbbb', 'audio', '', 'lineaaa')!.draft;
		l = addLine(l, 'boxaaa', 'boxccc', 'audio', '', 'linebbb')!.draft;
		expect(reconnectLine(l, 'lineaaa', 'to', 'boxaaa')).toBeNull();
		expect(reconnectLine(l, 'lineaaa', 'to', 'boxbbb')).toBeNull();
		expect(reconnectLine(l, 'lineaaa', 'to', 'nobody1')).toBeNull();
		expect(reconnectLine(l, 'lineaaa', 'to', 'boxccc')).toBeNull();
	});
});

describe('redo', () => {
	it('steps forward again after an undo, one change at a time', () => {
		const d0 = three();
		const d1 = nudgeBox(d0, 'boxaaa', 1, 0);
		const d2 = nudgeBox(d1, 'boxaaa', 1, 0);
		let h = push(push(emptyHistory(), d0), d1);
		const u1 = undo(h, d2)!;
		expect(sameDraft(u1.draft, d1)).toBe(true);
		const u2 = undo(u1.history, u1.draft)!;
		expect(sameDraft(u2.draft, d0)).toBe(true);
		const r1 = redo(u2.history, u2.draft)!;
		expect(sameDraft(r1.draft, d1)).toBe(true);
		const r2 = redo(r1.history, r1.draft)!;
		expect(sameDraft(r2.draft, d2)).toBe(true);
		expect(redo(r2.history, r2.draft)).toBeNull();
		h = r2.history;
		expect(h.past).toHaveLength(2);
	});
	it('is cleared by a new change', () => {
		const d0 = three();
		const d1 = nudgeBox(d0, 'boxaaa', 1, 0);
		const u = undo(push(emptyHistory(), d0), d1)!;
		expect(u.history.future).toHaveLength(1);
		const after = push(u.history, u.draft);
		expect(after.future).toEqual([]);
		expect(redo(after, d0)).toBeNull();
	});
});

describe('numberCables', () => {
	const withLines = (specs: [LineKind, string][]): Draft => {
		let d = two();
		d = addBox(d, { label: 'Router' }, 'boxccc')!.draft;
		const pairs: [string, string][] = [
			['boxaaa', 'boxbbb'],
			['boxbbb', 'boxaaa'],
			['boxaaa', 'boxccc'],
			['boxccc', 'boxaaa'],
			['boxbbb', 'boxccc'],
			['boxccc', 'boxbbb']
		];
		const used = new Map<string, number>();
		specs.forEach(([kind, tag], i) => {
			const [from, to] = pairs[(used.get(kind) ?? 0) % pairs.length];
			used.set(kind, (used.get(kind) ?? 0) + 1);
			const r = addLine(d, from, to, kind, '', `line${String(i).padStart(3, '0')}`)!;
			d = updateLine(r.draft, r.id, { tag });
		});
		return d;
	};

	it('fills empty tags per kind, counting from one', () => {
		const { draft, count } = numberCables(
			withLines([
				['audio', ''],
				['video', ''],
				['audio', ''],
				['video', '']
			])
		);
		expect(count).toBe(4);
		expect(draft.lines.map((l) => l.tag)).toEqual(['Audio 1', 'Video 1', 'Audio 2', 'Video 2']);
	});

	it('carries on after the highest number already used, never touching a written tag', () => {
		const { draft, count } = numberCables(
			withLines([
				['audio', 'Audio 7'],
				['audio', ''],
				['video', 'white tag'],
				['video', '']
			])
		);
		expect(count).toBe(2);
		expect(draft.lines.map((l) => l.tag)).toEqual(['Audio 7', 'Audio 8', 'white tag', 'Video 1']);
	});

	it('changes nothing, and says so, when every line has a tag', () => {
		const d = withLines([['audio', 'A']]);
		const r = numberCables(d);
		expect(r.count).toBe(0);
		expect(r.draft).toBe(d);
	});

	it('is one Undo step', () => {
		const d = withLines([
			['audio', ''],
			['video', '']
		]);
		const r = numberCables(d);
		const h = push(emptyHistory(), d);
		expect(undo(h, r.draft)!.draft).toEqual(d);
	});
});
