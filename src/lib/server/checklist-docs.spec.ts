// Checklists as hub documents: the Markdown shape, step ids, the one-time import from the
// Sheet copy, and ticks that keep working through the move and through edits.
// Placeholder content only (fixtures/snapshot.json: Sam, Pat, Jordan).
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import {
	checklistSlots,
	STEP_ID_RE,
	assignStepIds,
	newStepId,
	parseChecklist,
	stepsToMarkdown
} from '#lib/checklists.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listChecklists, stepKey, upsertSnapshot } from './db';
import { getBySlug, publish, restore, listRevisions } from './documents';
import { createChecklist, saveChecklist } from './checklist-docs';
import { guideSlugFromLink, importFromSheet, sheetChecklists } from './checklists.testutil';
import { applyTicks, cleanOp, loadChecklist } from './team-ticks';

describe('parseChecklist', () => {
	it('takes the first numbered list as the steps, with extras under each step', () => {
		const md = [
			'Read this first.',
			'',
			'1. Turn on the desk',
			'',
			'   So the mics have power.',
			'',
			'   > [!fix] If it stays dark',
			'   > See [the desk guide](/wiki/sound/desk#power).',
			'2. Check the **pulpit** mic',
			'',
			'After the steps.'
		].join('\n');
		const c = parseChecklist(md);
		expect(c.intro.map((b) => b.t)).toEqual(['p']);
		expect(c.steps.map((s) => s.text)).toEqual(['Turn on the desk', 'Check the pulpit mic']);
		expect(c.steps[0].more.map((b) => b.t)).toEqual(['p', 'callout']);
		expect(c.steps[1].more).toEqual([]);
		expect(c.after.map((b) => b.t)).toEqual(['p']);
	});
	it('has no steps without a numbered list', () => {
		expect(parseChecklist('Just words.').steps).toEqual([]);
	});
});

describe('stepsToMarkdown keeps Sheet wording exactly', () => {
	const tricky = [
		'Turn on the desk and the amp rack',
		'Set *both* mics_to 50% & check <levels>',
		'1. Not a nested list',
		'- not a bullet',
		'# not a heading',
		'Use the [blue] cable | the `left` one',
		'Mute ch 3 + 4!'
	];
	it('parses back to the same words', () => {
		expect(parseChecklist(stepsToMarkdown(tricky)).steps.map((s) => s.text)).toEqual(tricky);
	});
});

describe('assignStepIds', () => {
	let n = 0;
	const make = () => `new${String(++n).padStart(3, '0')}`;
	beforeEach(() => {
		n = 0;
	});
	const old = [
		{ text: 'A', id: '0' },
		{ text: 'B', id: '1' },
		{ text: 'C', id: '2' }
	];
	it('keeps ids when steps move', () => {
		expect(assignStepIds([old], ['C', 'A', 'B'], make)).toEqual(['2', '0', '1']);
	});
	it('gives an inserted step a new id and leaves the rest alone', () => {
		expect(assignStepIds([old], ['A', 'X', 'B', 'C'], make)).toEqual(['0', 'new001', '1', '2']);
	});
	it('keeps the id of a step whose words were tweaked in place', () => {
		expect(assignStepIds([old], ['A', 'B, gently', 'C'], make)).toEqual(['0', '1', '2']);
	});
	it('drops the id of a removed step', () => {
		expect(assignStepIds([old], ['A', 'C'], make)).toEqual(['0', '2']);
	});
	it('falls back to the live copy for a step taken out and put back', () => {
		expect(assignStepIds([[old[0]], old], ['A', 'B'], make)).toEqual(['0', '1']);
	});
	it('makes ids that never look like an old position', () => {
		for (let i = 0; i < 50; i++) {
			const id = newStepId();
			expect(STEP_ID_RE.test(id)).toBe(true);
			expect(/^\d/.test(id)).toBe(false);
		}
	});
});

describe('guideSlugFromLink', () => {
	it('reads hub guide links only', () => {
		expect(guideSlugFromLink('/wiki/sound/desk')).toBe('sound/desk');
		expect(guideSlugFromLink('https://hub.example/wiki/stream#start')).toBe('stream');
		expect(guideSlugFromLink('https://docs.google.com/document/d/x')).toBe('');
		expect(guideSlugFromLink('')).toBe('');
	});
});

describe('checklist documents over D1', () => {
	let db: ReturnType<typeof memoryD1>;
	const snap = structuredClone(fixture) as Snapshot;
	// Pat has Traditional Sound on the first fixture Sunday (see fixtures/snapshot.json).
	const row = snap.services.find((s) => s.slots.tradSound === 'Pat')!;
	const t = (min: number) => new Date(Date.UTC(2026, 10, 22, 12, min));

	beforeEach(async () => {
		db = memoryD1();
		await upsertSnapshot(db, structuredClone(snap));
	});

	it('shows published documents only, never the Sheet copy', async () => {
		// The Sheet's Checklists tab is in the mirror, but readers never see it.
		expect((await sheetChecklists(db)).length).toBeGreaterThan(0);
		expect(await listChecklists(db)).toEqual([]);
		const r = await createChecklist(db, 'traditional-sound', 'Pat', t(0));
		expect(r.ok).toBe(true);
		// A draft is not shown either.
		expect(await listChecklists(db)).toEqual([]);
		if (!r.ok) return;
		await publish(db, r.doc.id, 'Pat', '', t(1));
		expect((await listChecklists(db)).map((c) => c.doc?.slug)).toEqual(['traditional-sound']);
	});

	it('lists published checklists the earlier service first, then by job', async () => {
		await importFromSheet(db, 'Pat', t(0));
		const order = (await listChecklists(db)).map((c) => `${c.service} ${c.role}`);
		const slots = checklistSlots().map((s) => `${s.service} ${s.role}`);
		expect(order).toEqual(slots.filter((x) => order.includes(x)));
	});

	it('imports every slot once, word for word, published', async () => {
		const sheet = await sheetChecklists(db);
		const r = await importFromSheet(db, 'Pat', t(0));
		expect(r.made.length).toBe(sheet.length);
		const lists = await listChecklists(db);
		for (const c of sheet) {
			const now = lists.find((l) => l.service === c.service && l.role === c.role)!;
			expect(now.steps).toEqual(c.steps);
			expect(now.minutes).toBe(c.minutes);
			expect(now.ids).toEqual(c.steps.map((_, i) => String(i)));
			expect(now.doc).toMatchObject({ by: 'Pat', at: t(0).toISOString() });
		}
		// A second run leaves them alone.
		expect((await importFromSheet(db, 'Pat', t(1))).made).toEqual([]);
	});

	it('keeps ticks saved before the import, and after edits that move steps', async () => {
		const op = (step: string, ticked = true) => ({
			serviceId: row.id,
			step,
			ticked,
			at: new Date().toISOString()
		});
		// The import keeps each step's id equal to its old Sheet position, so a tick keyed by
		// position (as every tick saved before the import was) lands on the same step.
		await importFromSheet(db, 'Pat', t(0));
		const before = await applyTicks(db, 'Pat', [op(stepKey('Traditional', 'Sound', 1))]);
		expect(before.applied).toBe(1);

		let c = await loadChecklist(db, 'Pat', row.date, row.id);
		const sound = () => c.lists.find((l) => l.role === 'Sound' && l.service === 'Traditional')!;
		expect(sound().steps.map((s) => s.done)).toEqual([false, true, false, false]);

		// An editor puts a new step first and publishes: the tick stays on its step.
		const doc = (await getBySlug(db, 'checklist', 'traditional-sound'))!;
		const body = '1. Unlock the booth\n' + stepsToMarkdown(sound().steps.map((s) => s.text));
		const saved = await saveChecklist(
			db,
			doc,
			{ body, minutes: 50, guide: 'sound', note: 'Added a step', expectedUpdatedAt: doc.updatedAt },
			'Jordan',
			t(2)
		);
		expect(saved.ok).toBe(true);
		await publish(db, doc.id, 'Jordan', '', t(3));
		c = await loadChecklist(db, 'Pat', row.date, row.id);
		expect(sound().steps.map((s) => s.done)).toEqual([false, false, true, false, false]);
		expect(sound().minutes).toBe(50);
		expect(sound().guide).toBe('sound');
		expect(sound().doc).toMatchObject({ by: 'Jordan' });

		// The new step's tick key is accepted; a made-up one is not.
		const fresh = sound().steps[0].key;
		expect(cleanOp(op(fresh))).not.toBeNull();
		expect((await applyTicks(db, 'Pat', [op(fresh)])).applied).toBe(1);
		expect(
			(await applyTicks(db, 'Pat', [op(stepKey('Traditional', 'Sound', 'zzzzzzzz'))])).applied
		).toBe(0);
		// Old position keys past the end are refused.
		expect((await applyTicks(db, 'Pat', [op(stepKey('Traditional', 'Sound', 9))])).applied).toBe(0);
	});

	it('saves a conflict instead of overwriting, and restores keep their ids', async () => {
		await importFromSheet(db, 'Pat', t(0));
		const doc = (await getBySlug(db, 'checklist', 'traditional-sound'))!;
		const stale = await saveChecklist(
			db,
			doc,
			{ body: '1. One\n', minutes: null, guide: '', note: '', expectedUpdatedAt: 'old' },
			'Jordan',
			t(1)
		);
		expect(stale).toEqual({ ok: false, problem: 'conflict' });
		const revs = await listRevisions(db, doc.id);
		const first = revs[revs.length - 1];
		await saveChecklist(
			db,
			doc,
			{ body: '1. One\n', minutes: null, guide: '', note: 'x', expectedUpdatedAt: doc.updatedAt },
			'Jordan',
			t(2)
		);
		const back = await restore(db, doc.id, first.id, 'Jordan', t(3));
		expect(back.ok && back.doc.meta.stepIds).toEqual(['0', '1', '2', '3']);
	});

	it('cleanOp takes old position keys and new ids, nothing else', () => {
		const base = { serviceId: '2026-11-29', ticked: true, at: new Date().toISOString() };
		expect(cleanOp({ ...base, step: 'Traditional|Sound|3' })).not.toBeNull();
		expect(cleanOp({ ...base, step: 'Traditional|Sound|k3j9a8b2' })).not.toBeNull();
		expect(cleanOp({ ...base, step: 'Traditional|Sound|K3J9' })).toBeNull();
		expect(cleanOp({ ...base, step: 'Traditional|Sound|abc' })).toBeNull();
		expect(cleanOp({ ...base, step: 'Traditional|Choir|0' })).toBeNull();
	});
});
