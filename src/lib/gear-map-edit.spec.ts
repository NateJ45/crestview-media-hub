// Booth map editor steps. Placeholder names only.
import { describe, expect, it } from 'vitest';
import { cleanMapInput, GRID, MAP_LIMITS } from './gear-map';
import {
	addBox,
	addLine,
	boxAt,
	emptyHistory,
	moveBoxTo,
	nudgeBox,
	push,
	removeBox,
	resizeBox,
	reverseLine,
	sameDraft,
	setBoxLabel,
	undo,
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
