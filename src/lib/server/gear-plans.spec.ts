// Booth map plans: stages, checks, the plan picker's view, "Mark installed" and "Drop". Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { viewAs, type MapBox, type MapInput, type MapLine } from '#lib/gear-map.js';
import { cleanPlanInput, safeSheetUrl } from '#lib/gear-plan.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getMap, saveMap } from './gear-maps';
import {
	addCheck,
	archiveCheck,
	archivePlan,
	dropPlan,
	getPlan,
	listPlans,
	markInstalled,
	openPlansFor,
	savePlan,
	setCheckDone
} from './gear-plans';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const box = (id: string, x: number, label: string, over: Partial<MapBox> = {}): MapBox => ({
	id,
	gearId: '',
	label,
	x,
	y: 40,
	w: 160,
	h: 60,
	status: 'installed',
	...over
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

/** Desk -> Stagebox today; plan "p1" adds a Stream PC and retires the Stagebox. */
const mapInput = (plan: string): MapInput => ({
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [
		box('boxaaa', 40, 'Desk'),
		box('boxbbb', 400, 'Stagebox', { status: 'retiring', planId: plan }),
		box('boxccc', 760, 'Stream PC', { status: 'planned', planId: plan }),
		box('boxddd', 760, 'Other idea', { status: 'planned', planId: 'zzzzzz' })
	],
	lines: [
		line('lineaaa', 'boxaaa', 'boxbbb', { status: 'retiring', planId: plan }),
		line('linebbb', 'boxaaa', 'boxccc', { status: 'planned', planId: plan }),
		line('lineccc', 'boxaaa', 'boxddd', { status: 'planned', planId: 'zzzzzz' })
	]
});

async function setup() {
	const m = await saveMap(db, 'Sam', '', mapInput(''), '');
	if (!m.ok) throw new Error('map');
	const p = await savePlan(db, 'Sam', {
		id: '',
		mapId: m.id,
		input: { name: 'Add a stream PC', stage: 'agreed', notes: '', sheetUrl: '' },
		expected: ''
	});
	if (!p.ok) throw new Error('plan');
	// Attach the parts to the real plan id and save the map again.
	const cur = await getMap(db, m.id);
	const again = await saveMap(db, 'Sam', m.id, mapInput(p.id), cur!.updatedAt);
	if (!again.ok) throw new Error('resave');
	return { mapId: m.id, planId: p.id };
}

describe('plan words and links', () => {
	it('takes only an https link and a stage a leader may pick', () => {
		expect(safeSheetUrl('')).toBe('');
		expect(safeSheetUrl('https://example.com/sheet')).toBe('https://example.com/sheet');
		expect(safeSheetUrl('http://example.com')).toBeNull();
		expect(safeSheetUrl('javascript:alert(1)')).toBeNull();
		expect(safeSheetUrl('https://exa mple.com')).toBeNull();
		const bad = cleanPlanInput({ name: ' ', stage: 'installed', notes: '', sheetUrl: 'ftp://x' });
		expect(bad.ok).toBe(false);
		if (!bad.ok) expect(Object.keys(bad.problems).sort()).toEqual(['name', 'sheetUrl', 'stage']);
	});
});

describe('plans', () => {
	it('keep each part with its plan through a map save', async () => {
		const { mapId, planId } = await setup();
		const m = await getMap(db, mapId);
		expect(m!.boxes.find((b) => b.id === 'boxccc')!.planId).toBe(planId);
		expect((await openPlansFor(db, mapId)).map((p) => p.id)).toEqual([planId]);
	});

	it('refuse a plan id that is not an id', async () => {
		const bad = await saveMap(db, 'Sam', '', mapInput('Not An Id!'), '');
		expect(bad.ok).toBe(false);
	});

	it('light one plan: its parts stay, another plan is hidden, other retiring parts read as normal', async () => {
		const { mapId, planId } = await setup();
		const m = (await getMap(db, mapId))!;
		const mine = viewAs(m, 'plans', planId);
		expect(mine.boxes.map((b) => b.id).sort()).toEqual(['boxaaa', 'boxbbb', 'boxccc']);
		expect(mine.boxes.find((b) => b.id === 'boxbbb')!.status).toBe('retiring');
		const all = viewAs(m, 'plans');
		expect(all.boxes).toHaveLength(4);
		const other = viewAs(m, 'plans', 'zzzzzz');
		expect(other.boxes.find((b) => b.id === 'boxbbb')!.status).toBe('installed');
		expect(other.boxes.map((b) => b.id)).toContain('boxddd');
		expect(other.boxes.map((b) => b.id)).not.toContain('boxccc');
		const today = viewAs(m, 'today');
		expect(today.boxes.map((b) => b.id).sort()).toEqual(['boxaaa', 'boxbbb']);
	});

	it('check list: add, tick, untick, archive', async () => {
		const { planId } = await setup();
		expect((await addCheck(db, 'Sam Jones', planId, '  Is there a spare port? ')).ok).toBe(true);
		expect((await addCheck(db, 'Sam', planId, '   ')).ok).toBe(false);
		const plan = (await getPlan(db, planId))!;
		expect(plan.checkList.map((c) => c.text)).toEqual(['Is there a spare port?']);
		const id = plan.checkList[0].id;
		expect(await setCheckDone(db, 'Pat Smith', planId, id, true)).toBe(true);
		expect(await setCheckDone(db, 'Pat Smith', planId, id, true)).toBe(false);
		const ticked = (await getPlan(db, planId))!;
		expect(ticked.checkList[0].doneBy).toBe('Pat');
		expect(ticked.checks).toBe(1);
		expect(ticked.checksDone).toBe(1);
		expect(await setCheckDone(db, 'Pat', planId, id, false)).toBe(true);
		expect(await archiveCheck(db, 'Pat', planId, id)).toBe(true);
		expect((await getPlan(db, planId))!.checkList).toEqual([]);
	});

	it('save is guarded by the time the editor loaded', async () => {
		const { mapId, planId } = await setup();
		const plan = (await getPlan(db, planId))!;
		const edit = { name: 'Add a stream PC', stage: 'ordered', notes: 'n', sheetUrl: '' };
		// A later clock tick than the plan's own stamp: in the same millisecond the two stamps are
		// equal and the second save would not look stale (seen in CI, 2026-12-05).
		const first = await savePlan(
			db,
			'Sam',
			{ id: planId, mapId, input: edit, expected: plan.updatedAt },
			new Date(Date.parse(plan.updatedAt) + 1000)
		);
		expect(first.ok).toBe(true);
		const stale = await savePlan(db, 'Sam', {
			id: planId,
			mapId,
			input: edit,
			expected: plan.updatedAt
		});
		expect(stale).toEqual({ ok: false, stale: true });
	});
});

describe('Mark installed', () => {
	it('moves the parts in one go, creates the gear item, retires the old box and its lines', async () => {
		const { mapId, planId } = await setup();
		const r = await markInstalled(db, 'Sam', planId);
		expect(r).toEqual({ ok: true, created: 1 });
		const m = (await getMap(db, mapId))!;
		const pc = m.boxes.find((b) => b.id === 'boxccc')!;
		expect(pc.status).toBe('installed');
		expect(pc.gearId).not.toBe('');
		expect(pc.label).toBe('');
		const gear = await db
			.prepare(`SELECT name, kind, room FROM gear WHERE id = ?`)
			.bind(pc.gearId)
			.first<{ name: string; kind: string; room: string }>();
		expect(gear).toEqual({ name: 'Stream PC', kind: 'other', room: 'Main Sanctuary' });
		expect(m.boxes.map((b) => b.id)).not.toContain('boxbbb');
		expect(m.lines.map((l) => l.id)).toEqual(['linebbb', 'lineccc']);
		expect(m.lines.find((l) => l.id === 'linebbb')!.status).toBe('installed');
		// Another plan's parts are left alone.
		expect(m.boxes.find((b) => b.id === 'boxddd')!.status).toBe('planned');
		expect((await getPlan(db, planId))!.stage).toBe('installed');
	});

	it('does nothing on a double press', async () => {
		const { planId } = await setup();
		expect((await markInstalled(db, 'Sam', planId)).ok).toBe(true);
		expect(await markInstalled(db, 'Sam', planId)).toEqual({ ok: false, reason: 'already' });
		const n = await db.prepare(`SELECT COUNT(*) AS n FROM gear`).first<{ n: number }>();
		expect(n!.n).toBe(1);
	});

	it('is one guarded write: two at once make one item', async () => {
		const { planId } = await setup();
		const both = await Promise.all([
			markInstalled(db, 'Sam', planId),
			markInstalled(db, 'Pat', planId)
		]);
		expect(both.filter((r) => r.ok)).toHaveLength(1);
		const n = await db.prepare(`SELECT COUNT(*) AS n FROM gear`).first<{ n: number }>();
		expect(n!.n).toBe(1);
	});

	it('refuses a plan that is gone or already dropped', async () => {
		expect(await markInstalled(db, 'Sam', 'nope1234')).toEqual({ ok: false, reason: 'missing' });
		const { planId } = await setup();
		expect((await dropPlan(db, 'Sam', planId)).ok).toBe(true);
		expect(await markInstalled(db, 'Sam', planId)).toEqual({ ok: false, reason: 'already' });
	});
});

describe('Drop', () => {
	it('archives planned parts and gives retiring parts back as installed', async () => {
		const { mapId, planId } = await setup();
		expect((await dropPlan(db, 'Sam', planId)).ok).toBe(true);
		const m = (await getMap(db, mapId))!;
		expect(m.boxes.map((b) => b.id).sort()).toEqual(['boxaaa', 'boxbbb', 'boxddd']);
		expect(m.boxes.find((b) => b.id === 'boxbbb')!.status).toBe('installed');
		expect(m.lines.map((l) => l.id).sort()).toEqual(['lineaaa', 'lineccc']);
		expect(m.lines.find((l) => l.id === 'lineaaa')!.status).toBe('installed');
	});

	it('an over plan can be archived and leaves the list', async () => {
		const { mapId, planId } = await setup();
		expect(await archivePlan(db, 'Sam', planId)).toBe(false);
		await dropPlan(db, 'Sam', planId);
		expect(await archivePlan(db, 'Sam', planId)).toBe(true);
		expect(await listPlans(db, { mapId })).toEqual([]);
		expect((await listPlans(db, { mapId, archived: true })).map((p) => p.id)).toEqual([planId]);
	});
});
