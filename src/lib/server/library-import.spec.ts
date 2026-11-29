// scripts/library-import: planning and SQL over placeholder files, run against the real
// migrations. No wrangler and no real documents.
import { describe, expect, it } from 'vitest';
import {
	importId,
	planImport,
	planSql,
	safeRelative
} from '../../../scripts/library-import-lib.mjs';
import { memoryD1 } from './d1-sqlite.testutil';
import { docx } from './docx.testutil';
import { pdf } from './pdf.testutil';
import { getLibraryItem, listLibrary, searchLibrary } from './library';
import { readUpload } from './library-files';
import { listGear } from './gear';

const text = (s: string) => new TextEncoder().encode(s);
const long = `${"Placeholder sentence; with a quote ' and BEGIN TRANSACTION; and an emoji 🎬. ".repeat(
	900
)}lastword`;
const files: Record<string, Uint8Array> = {
	'source/a/notes.docx': docx(['Placeholder cable run']),
	'source/b/plan.pdf': pdf([{ y: 100, pieces: [{ x: 50, text: 'Placeholder firmware' }] }]),
	'source/c/photo.jpg': new Uint8Array([0xff, 0xd8, 0xff, 0]),
	'text/photo.txt': text('Label one: SDI IN\r\n--- page 2 ---\r\nLabel two: status lights'),
	'text/long.txt': text(long),
	'source/d/bad.exe': text('MZ\u0000')
};

const manifest = [
	{
		key: 'notes',
		file: 'source/a/notes.docx',
		title: 'Placeholder notes',
		kind: 'procedure',
		room: 'Main Sanctuary',
		date: '2026-09',
		from: 'Sound lead',
		status: 'superseded',
		supersededBy: 'plan',
		gear: ['Placeholder switcher', 'Nothing by this name']
	},
	{
		key: 'plan',
		file: 'source/b/plan.pdf',
		title: 'Placeholder plan',
		kind: 'wiring',
		visibility: 'coordinators'
	},
	{
		key: 'photo',
		file: 'source/c/photo.jpg',
		text: 'text/photo.txt',
		title: 'Placeholder photo',
		kind: 'photo'
	},
	{ key: 'long', text: 'text/long.txt', title: 'A long note', kind: 'meeting' },
	{
		key: 'manual',
		title: 'Placeholder manual',
		kind: 'manual',
		model: 'PH-100',
		link: 'https://example.com/ph100.pdf'
	}
];

const run = (over: Partial<Parameters<typeof planImport>[0]> = {}) =>
	planImport({
		manifest,
		readFile: async (p) => files[p] ?? null,
		readUpload: (bytes, name) => readUpload(new File([bytes as Uint8Array<ArrayBuffer>], name)),
		register: [{ name: 'Placeholder switcher', kind: 'switcher', job: 'stream', state: 'working' }],
		...over
	});

const AS_TEAM = { roles: ['volunteer' as const] };

describe('library import', () => {
	it('refuses a path that leaves the folder', () => {
		expect(safeRelative('source\\a\\b.pdf')).toBe('source/a/b.pdf');
		for (const bad of ['../x', 'a/../../x', '/etc/x', 'C:/x', ''])
			expect(safeRelative(bad)).toBeNull();
	});

	it('plans every entry with its text, gear and replacement', async () => {
		const plan = await run();
		expect(plan.problems).toEqual([]);
		expect(plan.warnings.join()).toContain('Nothing by this name');
		const by = Object.fromEntries(plan.items.map((i) => [i.key, i]));
		expect(by.notes.bodyFrom).toBe('file');
		expect(by.notes.supersededBy).toBe(importId('plan'));
		expect(by.notes.gear).toEqual([plan.gearToAdd[0].id]);
		expect(by.photo.bodyFrom).toBe('typed');
		expect(by.photo.body).toBe('Label one: SDI IN\n\f\nLabel two: status lights');
		expect(by.manual.file).toBeNull();
		expect(by.plan.file!.key).toMatch(
			new RegExp(`^library/${importId('plan')}/[0-9a-f]{8}/plan\\.pdf$`)
		);
	});

	it('writes SQL the database takes, searchable and complete', async () => {
		const db = memoryD1();
		const plan = await run();
		const sql = planSql(plan, '2026-11-29T00:00:00.000Z');
		for (const s of sql) {
			expect(s.length).toBeLessThan(100_000);
			db.raw.exec(s);
		}
		expect((await listLibrary(db, { priv: true })).length).toBe(5);
		expect((await listLibrary(db, { priv: false })).length).toBe(4);
		expect((await listGear(db)).map((g) => g.name)).toEqual(['Placeholder switcher']);
		// Long text arrives whole, in order, awkward characters and all.
		const item = await getLibraryItem(db, importId('long'), { priv: true });
		expect(item!.body).toBe(long);
		const hit = async (q: string) => (await searchLibrary(db, AS_TEAM, q)).map((h) => h.item.title);
		expect(await hit('lastword')).toEqual(['A long note']);
		expect(await hit('SDI')).toEqual(['Placeholder photo']);
		expect(await hit('PH-100')).toEqual(['Placeholder manual']);
		// The coordinators' PDF is not searchable by the team.
		expect(await hit('firmware')).toEqual([]);
	});

	it('leaves entries already there alone, and reports what is wrong', async () => {
		const again = await run({ existing: new Set(manifest.map((m) => m.key)) });
		expect(again.items).toEqual([]);
		expect(again.skipped.length).toBe(5);
		const bad = await run({
			manifest: [
				{ key: 'x', title: '', kind: 'nope' },
				{ key: 'y', title: 'Y', kind: 'other', file: '../y.pdf' },
				{ key: 'z', title: 'Z', kind: 'other', file: 'source/d/bad.exe' },
				{ key: 'z', title: 'Z again', kind: 'other', supersededBy: 'gone' }
			]
		});
		const all = bad.problems.join('\n');
		for (const piece of ['title:', 'kind:', 'not found', 'takes PDF', 'used twice', 'gone'])
			expect(all).toContain(piece);
	});
});
