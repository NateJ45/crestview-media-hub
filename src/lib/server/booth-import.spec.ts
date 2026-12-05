// scripts/booth-import-lib.mjs: its checks agree with the app's own, and its SQL, run against
// the real migrations, is idempotent and never overwrites a coordinator's edit. Placeholder
// content only.
import { describe, expect, it } from 'vitest';
import {
	buildSql,
	checkGearRow,
	checkPanicRow,
	d1NameFrom,
	gearIdFor,
	parseArgs,
	planGear,
	planPanic
} from '../../../scripts/booth-import-lib.mjs';
import { cleanGearInput, GEAR_ID_RE, type GearInput } from '#lib/gear.js';
import { cleanPanic, type PanicContent } from '#lib/panic.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { listGear } from './gear';
import { listPanicRecords } from './panic-cards';

const gear = (over: Record<string, unknown> = {}) => ({
	name: 'Test mixer',
	kind: 'desk',
	job: 'sound',
	room: 'Main Sanctuary',
	purpose: 'Mixes the band for Sam.',
	guides: ['sound/desk-basics'],
	state: 'working',
	...over
});
const card = (over: Record<string, unknown> = {}) => ({
	slug: 'test-no-sound',
	title: 'No sound from the test mixer',
	job: 'sound',
	tries: [{ text: 'Check the main fader.', guide: 'sound/desk-basics' }, 'Check the cable.'],
	grab: 'The sound lead',
	gear: [],
	fallback: 'Carry on without it and tell Pat after.',
	...over
});

describe('mirrors the app checks', () => {
	const gearCases = [
		gear(),
		gear({ name: '' }),
		gear({ name: 'x'.repeat(61) }),
		gear({ kind: 'toaster' }),
		gear({ job: 'sing' }),
		gear({ job: '' }),
		gear({ state: 'broken' }),
		gear({ purpose: 'y'.repeat(301) }),
		gear({ guides: ['Bad Slug'] }),
		gear({ guides: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })
	];
	it.each(gearCases.map((c, i) => [i, c] as const))('gear case %i', (_i, c) => {
		const real = cleanGearInput({ notes: '', ...c } as unknown as GearInput);
		const mine = checkGearRow(c);
		expect(!!mine.value).toBe(real.ok);
		if (real.ok && mine.value)
			expect({ ...mine.value, id: undefined }).toEqual({ ...real.value, id: undefined });
	});

	const panicCases = [
		card(),
		card({ title: '' }),
		card({ job: 'sing' }),
		card({ tries: [] }),
		card({ tries: ['1', '2', '3', '4', '5', '6'] }),
		card({ tries: ['z'.repeat(111)] }),
		card({ tries: [{ text: 'ok', guide: 'Bad Guide' }] }),
		card({ grab: '' }),
		card({ fallback: '' }),
		card({ fallback: 'f'.repeat(221) })
	];
	it.each(panicCases.map((c, i) => [i, c] as const))('panic case %i', (_i, c) => {
		const input = {
			...c,
			tries: (c.tries as (string | { text: string; guide: string })[]).map((t) =>
				typeof t === 'string' ? { text: t, guide: '' } : t
			)
		} as unknown as PanicContent;
		const real = cleanPanic(input);
		const mine = checkPanicRow(c);
		expect(!!mine.value).toBe(real.ok);
		if (real.ok && mine.value) {
			const { slug: _slug, ...rest } = mine.value;
			expect(rest).toEqual(real.value);
		}
	});
});

describe('planning', () => {
	it('derives stable sticker ids the app accepts', () => {
		const id = gearIdFor('Test mixer', 'Main Sanctuary');
		expect(GEAR_ID_RE.test(id)).toBe(true);
		expect(gearIdFor(' test  MIXER ', 'main sanctuary')).toBe(id);
	});
	it('skips bad and repeated rows and reports what has no column', () => {
		const plan = planGear([
			gear(),
			gear(),
			gear({ name: 'Test lamp', kind: 'toaster' }),
			gear({ name: 'Test cable', kind: 'cable', serial: 'ABC123' }),
			'nope'
		]);
		expect(plan.ok.map((r) => r.index)).toEqual([0, 3]);
		expect(plan.skipped.map((s) => s.index)).toEqual([1, 2, 4]);
		expect(plan.skipped[0].problems[0]).toMatch(/row 1/);
		expect(plan.dropped).toEqual({ serial: 1 });
	});
	it('warns about panic gear ids the gear file lacks', () => {
		const plan = planPanic([card({ gear: ['23456a'] })], new Set(['zzzzzz']));
		expect(plan.ok).toHaveLength(1);
		expect(plan.warnings).toHaveLength(1);
	});
});

describe('SQL against the real schema', () => {
	const at1 = '2026-11-29T10:00:00.000Z';
	const at2 = '2026-11-29T11:00:00.000Z';
	const run = (db: ReturnType<typeof memoryD1>, at: string, g = [gear()], p = [card()]) =>
		db.raw.exec(buildSql(planGear(g), planPanic(p), at));

	it('raises the documents stamp so a running Worker drops its copy', () => {
		const db = memoryD1();
		const v = () =>
			(
				db.raw.prepare(`SELECT v FROM data_version WHERE name = 'documents'`).get() as
					{ v: number } | undefined
			)?.v ?? 0;
		run(db, at1);
		expect(v()).toBe(1);
		run(db, at2);
		expect(v()).toBe(2);
	});

	it('loads gear and a card the app can read, and a re-run changes nothing', async () => {
		const db = memoryD1();
		run(db, at1);
		run(db, at2);
		const items = await listGear(db);
		expect(items).toHaveLength(1);
		expect(items[0].name).toBe('Test mixer');
		expect(items[0].updatedAt).toBe(at1);
		const cards = (await listPanicRecords(db)).filter((c) => c.slug === 'test-no-sound');
		expect(cards).toHaveLength(1);
		expect(cards[0].draft).toBe(false);
		expect(cards[0].tries).toHaveLength(2);
		const revs = db.raw.prepare('SELECT COUNT(*) AS n FROM document_revisions').get() as {
			n: number;
		};
		expect(revs.n).toBe(1);
	});

	it('updates its own rows when the words change', async () => {
		const db = memoryD1();
		run(db, at1);
		run(db, at2, [gear({ purpose: 'New words.' })], [card({ grab: 'The booth lead' })]);
		expect((await listGear(db))[0].purpose).toBe('New words.');
		const c = (await listPanicRecords(db)).find((x) => x.slug === 'test-no-sound');
		expect(c?.grab).toBe('The booth lead');
	});

	it('never overwrites a leader edit or an archive, and quotes apostrophes', async () => {
		const db = memoryD1();
		run(db, at1, [gear({ name: "Pat's mixer" })]);
		db.raw.exec(
			"UPDATE gear SET purpose = 'Edited by hand', updated_by = 'Jordan'; UPDATE documents SET status = 'archived', updated_by = 'Jordan'"
		);
		run(db, at2, [gear({ name: "Pat's mixer", purpose: 'Import again' })], [card({ grab: 'X' })]);
		expect((await listGear(db))[0].purpose).toBe('Edited by hand');
		const doc = db.raw.prepare("SELECT status, meta FROM documents WHERE kind = 'panic'").get() as {
			status: string;
			meta: string;
		};
		expect(doc.status).toBe('archived');
		expect(doc.meta).toContain('The sound lead');
	});
});

describe('arguments', () => {
	it('is a dry run by default', () => {
		expect(parseArgs(['g.json']).mode).toBe('dry');
		expect(parseArgs(['g.json', '--local', '--panic', 'p.json'])).toMatchObject({
			mode: 'local',
			panicFile: 'p.json',
			errors: []
		});
	});
	it('refuses --remote without --yes-remote', () => {
		expect(parseArgs(['g.json', '--remote']).errors.join(' ')).toMatch(/--yes-remote/);
		expect(parseArgs(['g.json', '--remote', '--yes-remote']).errors).toEqual([]);
		expect(parseArgs(['g.json', '--yes-remote']).errors.length).toBe(1);
		expect(parseArgs(['g.json', '--local', '--remote', '--yes-remote']).errors.length).toBe(1);
	});
	it('reads the database name', () => {
		expect(d1NameFrom('{ // c\n "database_name": "some-db" }')).toBe('some-db');
	});
});
