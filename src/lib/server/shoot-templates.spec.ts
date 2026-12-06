// Shoot templates: the built-in defaults, the checks, and the published-over-default reader
// (over the real migrations). Placeholder words only.
import { beforeEach, describe, expect, it } from 'vitest';
import {
	cleanTemplateItems,
	defaultShootTemplates,
	resolveTemplates,
	toTemplates,
	validateTemplateItems
} from '#lib/shoot-templates.js';
import { allShots, parseShotList } from '#lib/shot-list.js';
import { cleanShootInput } from '#lib/shoots.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	archiveShootTemplates,
	publishShootTemplates,
	readShootTemplates,
	saveShootTemplates,
	shootTemplateEditorItems,
	getShootTemplateDoc
} from './shoot-templates';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('the built-in templates', () => {
	const list = toTemplates(defaultShootTemplates());
	it('are the five the plan names, each valid for the Post a shoot form', () => {
		expect(list.map((t) => t.id)).toEqual([
			'christmas-eve',
			'easter',
			'baptism',
			'fellowship-meal',
			'concert'
		]);
		for (const t of list) {
			const ok = cleanShootInput({
				title: t.name,
				date: '2026-12-24',
				start: '16:00',
				kind: t.kind,
				needs: 2,
				brief: t.brief,
				situations: t.situations.join(',')
			});
			expect(ok.ok, t.id).toBe(true);
		}
	});
	it('have a real shot list: sections, tags and at least one must-have', () => {
		for (const t of list) {
			const sections = parseShotList(t.brief);
			expect(sections.length, t.id).toBeGreaterThan(1);
			const shots = allShots(sections);
			expect(shots.length, t.id).toBeGreaterThan(5);
			expect(
				shots.every((s) => s.tag !== null),
				t.id
			).toBe(true);
			expect(
				shots.some((s) => s.must),
				t.id
			).toBe(true);
		}
	});
	it('carry no names, dates, prices or email addresses', () => {
		for (const t of list)
			expect(`${t.name} ${t.brief}`, t.id).not.toMatch(/\d{4}-\d\d-\d\d|\$|@|—/);
	});
	it('mark Christmas Eve as low light, candlelight, candids and food', () => {
		expect(list[0].situations).toEqual(['low-light', 'candlelight', 'candids', 'food']);
	});
});

describe('checking an edited list', () => {
	it('needs a name and a kind, and keeps the checkboxes only when true', () => {
		const bad = validateTemplateItems([{ id: 'a', name: '', kind: 'both', brief: '' }]);
		expect(bad.ok).toBe(false);
		const ok = validateTemplateItems([
			{
				id: 'a',
				name: 'Choir night',
				kind: 'video',
				brief: 'Video: Wide',
				candids: true,
				stage: false
			}
		]);
		expect(ok.ok).toBe(true);
		if (ok.ok) {
			expect(ok.items[0].candids).toBe(true);
			expect(ok.items[0].stage).toBeUndefined();
			expect(toTemplates(ok.items)[0]).toMatchObject({ kind: 'video', situations: ['candids'] });
		}
	});
	it('refuses a kind that is not photo, video or both, and a brief that is too long', () => {
		expect(validateTemplateItems([{ id: 'a', name: 'X', kind: 'drone' }]).ok).toBe(false);
		expect(
			validateTemplateItems([{ id: 'a', name: 'X', kind: 'both', brief: 'a'.repeat(4001) }]).ok
		).toBe(false);
		expect(validateTemplateItems('nope').ok).toBe(false);
	});
	it('gives every item a permanent id and keeps archived ones out of the form', () => {
		const items = cleanTemplateItems([
			{ name: 'A', kind: 'both' },
			{ id: 'x', name: 'B', kind: 'photo', archived: true }
		]);
		expect(items[0].id).toBeTruthy();
		expect(toTemplates(items).map((t) => t.name)).toEqual(['A']);
	});
	it('falls back to the built-in list when nothing usable is published', () => {
		expect(resolveTemplates(undefined)).toHaveLength(5);
		expect(resolveTemplates({ items: 'broken' })).toHaveLength(5);
		expect(resolveTemplates({ items: [] })).toHaveLength(5);
	});
});

describe('reading and saving over D1', () => {
	it('offers the built-in templates before anything is published', async () => {
		expect((await readShootTemplates(db)).map((t) => t.id)).toContain('christmas-eve');
		expect(shootTemplateEditorItems(null)).toHaveLength(5);
	});

	it('a saved draft changes nothing for the form; publish does', async () => {
		const items = [
			{ id: 'c1', name: 'Choir night', kind: 'both', brief: 'Photo: Choir', stage: true }
		];
		const saved = await saveShootTemplates(db, items, 'Added one', 'Nathan');
		expect(saved.ok).toBe(true);
		expect((await readShootTemplates(db)).map((t) => t.id)).toContain('christmas-eve');
		const p = await publishShootTemplates(db, 'Nathan', 'Live');
		expect(p.ok).toBe(true);
		const live = await readShootTemplates(db);
		expect(live).toEqual([
			{ id: 'c1', name: 'Choir night', kind: 'both', brief: 'Photo: Choir', situations: ['stage'] }
		]);
		const doc = await getShootTemplateDoc(db);
		expect(shootTemplateEditorItems(doc)[0].id).toBe('c1');
	});

	it('hiding the list brings the built-in templates back, and keeps the document', async () => {
		await saveShootTemplates(db, [{ id: 'c1', name: 'Choir night', kind: 'both' }], 'x', 'Nathan');
		await publishShootTemplates(db, 'Nathan', 'Live');
		expect(await archiveShootTemplates(db, 'Nathan')).toMatchObject({ ok: true });
		expect((await readShootTemplates(db)).map((t) => t.id)).toContain('christmas-eve');
		expect(await getShootTemplateDoc(db)).not.toBeNull();
	});
});
