// Faith texts end to end with PLACEHOLDER words only: the importer builds documents, the loader
// reads them back, the selectors pick by date, and the opt-ins are the person's own switches.
// No real devotional, catechism or prayer text is in this file.
import { beforeEach, describe, expect, it } from 'vitest';
import { buildDocs, docSql } from '../../../scripts/faith-import-lib.mjs';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	cachedPassages,
	faithPrefs,
	faithRefsFor,
	loadFaith,
	loadOffice,
	setFaithPref
} from './faith';
import {
	OFFICE_WINDOWS,
	catechismFor,
	churchHour,
	crewPrayerFor,
	hourWords,
	officeAt,
	planDayKey,
	weekNumber
} from '../faith/select';
import { faithHasContent } from '../faith/view';
import { bibleIdOf } from '../bible-ref';

let db: ReturnType<typeof memoryD1>;
const NOW = new Date('2026-12-06T15:00:00Z'); // a Sunday, 9 a.m. church time

const sources = {
	'spurgeon-morning.json': { '12-06': { ref: 'Psalm 1:1', text: 'Placeholder morning words.' } },
	'spurgeon-evening.json': { '12-06': { ref: 'Psalm 2:1', text: 'Placeholder evening words.' } },
	'mcheyne.json': { '12-06': ['Genesis 1', 'Psalm 119', 'Matthew 1', 'Acts 1'] },
	'westminster-shorter-catechism.json': [
		{
			n: 1,
			q: 'Placeholder question one?',
			a: 'Placeholder answer one.',
			proofs: ['Romans 11:36']
		},
		{ n: 2, q: 'Placeholder question two?', a: 'Placeholder answer two.', proofs: [] }
	],
	'heidelberg.json': [
		{ day: 1, title: 'Placeholder', qa: [{ n: 1, q: 'Placeholder?', a: 'Placeholder.' }] }
	],
	'creeds.json': [
		{ id: 'apostles', name: "The Apostles' Creed", text: 'Placeholder creed.' },
		{ id: 'nicene', name: 'The Nicene Creed', text: 'Placeholder nicene.' }
	],
	'bcp-collects.json': {
		'advent-2': { title: 'Placeholder collect', text: 'Placeholder collect words.' }
	},
	'matthew-henry-prayer.json': [{ title: 'Adoration', text: 'Placeholder prayer words.' }],
	'bcp-office.json': {
		morning: {
			name: 'Morning Prayer',
			parts: [{ heading: 'Opening', text: 'Placeholder opening.' }]
		}
	},
	'bcp-psalter.json': { '23': { title: '', text: 'Placeholder psalm.' } },
	'bcp-lectionary.json': {
		'12-06': { morning: { psalms: [23], lessons: ['Genesis 1'] } }
	}
};

async function importAll() {
	const { docs, problems } = buildDocs(sources);
	expect(problems).toEqual([]);
	for (const d of docs) for (const sql of docSql(d, NOW.toISOString())) db.raw.exec(sql);
	return docs;
}

beforeEach(() => {
	db = memoryD1();
});

describe('the importer', () => {
	it('builds one document per month, per psalter part and per text', async () => {
		const docs = await importAll();
		const slugs = docs.map((d) => d.slug);
		expect(slugs).toContain('spurgeon-morning-12');
		expect(slugs).toContain('bcp-psalter-1');
		expect(slugs).toContain('westminster-shorter-catechism');
	});

	it('refuses a malformed source and keeps going on the rest', () => {
		const { docs, problems } = buildDocs({
			'creeds.json': [{ nope: 1 }],
			'mcheyne.json': { '01-01': ['Genesis 1'] }
		});
		expect(problems.length).toBe(1);
		expect(docs.map((d) => d.slug)).toEqual(['mcheyne']);
	});

	it('does not overwrite a document a person has edited', async () => {
		await importAll();
		db.raw.prepare(`UPDATE documents SET updated_by = 'Sam' WHERE slug = 'creeds'`).run();
		const { docs } = buildDocs({
			'creeds.json': [{ id: 'apostles', name: 'New', text: 'Changed.' }]
		});
		for (const sql of docSql(docs[0], '2026-12-07T00:00:00Z')) db.raw.exec(sql);
		const meta = db.raw.prepare(`SELECT meta FROM documents WHERE slug = 'creeds'`).get() as {
			meta: string;
		};
		expect(meta.meta).toContain('Placeholder creed');
	});
});

describe('the selectors', () => {
	it('walks the catechism one question a week, round and round', () => {
		const items = [1, 2, 3].map((n) => ({ n, q: `q${n}`, a: `a${n}`, proofs: [] }));
		const w0 = catechismFor('2026-01-04', items)!.n;
		expect(catechismFor('2026-01-10', items)!.n).toBe(w0);
		expect(catechismFor('2026-01-11', items)!.n).toBe((w0 % 3) + 1);
		expect(weekNumber('2026-12-06')).toBe(48);
	});

	it('alternates Henry and the collect by week, and falls back when one is missing', () => {
		const henry = [{ title: 'H', text: 'h' }];
		const collect = { title: 'C', text: 'c' };
		const a = crewPrayerFor('2026-12-06', henry, collect)!.from;
		const b = crewPrayerFor('2026-12-13', henry, collect)!.from;
		expect(a).not.toBe(b);
		expect(crewPrayerFor('2026-12-06', [], collect)!.from).toBe('collect');
		expect(crewPrayerFor('2026-12-13', henry, null)!.from).toBe('henry');
		expect(crewPrayerFor('2026-12-13', [], null)).toBeNull();
	});

	it('offers the office for the church hour', () => {
		expect(officeAt(8)).toBe('morning');
		expect(officeAt(13)).toBe('noonday');
		expect(officeAt(18)).toBe('evening');
		expect(officeAt(22)).toBe('compline');
		expect(officeAt(2)).toBe('compline');
	});

	it('opens offices at the edges of their windows, by the church clock', () => {
		const at = [4, 5, 11, 12, 15, 16, 20, 21, 23, 0].map(officeAt);
		expect(at).toEqual([
			'compline',
			'morning',
			'morning',
			'noonday',
			'noonday',
			'evening',
			'evening',
			'compline',
			'compline',
			'compline'
		]);
		// 3:30 p.m. in the church's winter (UTC-5) and summer (UTC-4) is still Noonday Prayer.
		expect(officeAt(churchHour(new Date('2026-12-05T20:30:00Z')))).toBe('noonday');
		expect(officeAt(churchHour(new Date('2026-07-05T19:30:00Z')))).toBe('noonday');
		expect(officeAt(churchHour(new Date('2026-12-05T21:00:00Z')))).toBe('evening');
	});

	it('prints the hour from the same windows the clock uses', () => {
		expect(OFFICE_WINDOWS.map((w) => hourWords(w.id))).toEqual([
			'Morning, 5 a.m. to noon',
			'Midday, noon to 4 p.m.',
			'Evening, 4 to 9 p.m.',
			'Night, 9 p.m. to 5 a.m.'
		]);
		for (const w of OFFICE_WINDOWS) expect(officeAt(w.from)).toBe(w.id);
	});

	it('gives 29 February the readings of 28 February', () => {
		expect(planDayKey('2028-02-29')).toBe('02-28');
		expect(planDayKey('2028-03-01')).toBe('03-01');
	});

	it('reads chapters as well as verses', () => {
		expect(bibleIdOf('Genesis 1')).toBe('GEN.1');
		expect(bibleIdOf('Colossians 3:23-24')).toBe('COL.3.23-COL.3.24');
		expect(bibleIdOf('Not a book 4')).toBeNull();
	});
});

describe('loadFaith', () => {
	it('says nothing when no text is imported', async () => {
		const f = await loadFaith(db, '2026-12-06', NOW, 'Sam');
		expect(faithHasContent(f)).toBe(false);
		expect(f.year.label).toBe('Second Sunday of Advent');
	});

	it('reads the day and the Office for everyone, M’Cheyne and Heidelberg only for someone who chose them', async () => {
		await importAll();
		const plain = await loadFaith(db, '2026-12-06', NOW, 'Sam');
		expect(plain.devotional.morning?.text).toContain('Placeholder morning');
		expect(plain.catechism?.proofs).toEqual([{ ref: 'Romans 11:36', cached: null }]);
		expect(plain.plan).toBeNull();
		expect(plain.heidelberg).toBeNull();
		// The Daily Office needs no opt-in: set whenever its text is on file.
		expect(plain.office?.id).toBe('morning');

		await setFaithPref(db, 'Sam', 'mcheyne', true);
		await setFaithPref(db, 'Sam', 'office', true);
		await setFaithPref(db, 'Sam', 'heidelberg', true);
		const mine = await loadFaith(db, '2026-12-06', NOW, 'Sam');
		expect(mine.plan?.map((p) => p.ref)).toEqual(['Genesis 1', 'Psalm 119', 'Matthew 1', 'Acts 1']);
		expect(mine.heidelberg?.day).toBe(1);
		expect(mine.office?.id).toBe('morning');
		// Pat chose nothing: the opt-ins stay off for them.
		expect((await loadFaith(db, '2026-12-06', NOW, 'Pat')).plan).toBeNull();
	});

	it('stores no streak: a switch is one row per person, and it can be turned off', async () => {
		await setFaithPref(db, 'Sam', 'mcheyne', true);
		await setFaithPref(db, 'Sam', 'mcheyne', false);
		expect(await faithPrefs(db, 'Sam')).toEqual({
			mcheyne: false,
			heidelberg: false,
			office: false
		});
		const cols = db.raw.prepare(`PRAGMA table_info(faith_prefs)`).all() as { name: string }[];
		expect(cols.map((c) => c.name).sort()).toEqual([
			'heidelberg',
			'mcheyne',
			'office',
			'person',
			'updated_at'
		]);
	});
});

describe('Scripture is only the cached NIV', () => {
	it('shows cached words when a row is young enough and the bare reference otherwise', async () => {
		await importAll();
		db.raw
			.prepare(
				`INSERT INTO verse_cache (ref, bible_id, version, text, copyright, fums_token, fetched_at) VALUES (?, 'b', 'NIV', 'Placeholder NIV words.', '', 'tok', ?)`
			)
			.run('Romans 11:36', NOW.toISOString());
		db.raw
			.prepare(
				`INSERT INTO verse_cache (ref, bible_id, version, text, copyright, fums_token, fetched_at) VALUES (?, 'b', 'NIV', 'Old.', '', '', ?)`
			)
			.run('Genesis 1', '2026-01-01T00:00:00Z');
		const got = await cachedPassages(db, ['Romans 11:36', 'Genesis 1'], NOW);
		expect(Object.keys(got)).toEqual(['Romans 11:36']);
		expect(got['Romans 11:36'].credit).toContain('Biblica');
		const f = await loadFaith(db, '2026-12-06', NOW, 'Sam');
		expect(f.catechism?.proofs[0].cached?.text).toBe('Placeholder NIV words.');
	});

	it('lists the references the pull should keep: the Office lessons for all, M’Cheyne only if opted into', async () => {
		await importAll();
		const none = await faithRefsFor(db, ['2026-12-06']);
		expect(none).toContain('Numbers 6:24-26');
		// The Daily Office is on home for everyone, so its lesson is kept with no opt-in.
		expect(none).toContain('Genesis 1');
		// M'Cheyne's other chapters are kept only once someone opts in.
		expect(none).not.toContain('Psalm 119');
		await setFaithPref(db, 'Sam', 'mcheyne', true);
		await setFaithPref(db, 'Sam', 'office', true);
		const refs = await faithRefsFor(db, ['2026-12-06']);
		expect(refs).toContain('Psalm 119');
		expect(refs).toContain('Genesis 1');
		expect(refs).toContain('Romans 11:36');
	});
});

describe('this Sunday’s readings from the order of worship', () => {
	const order = {
		type: 'order',
		header: [],
		items: [
			{
				heading: 'SCRIPTURE READING',
				title: '',
				who: '',
				hymn: null,
				notes: ['Isaiah 40:1-5'],
				kind: 'read'
			}
		]
	};
	const insert = (parsed: unknown) =>
		db
			.prepare(
				`INSERT INTO worship_docs (id, sunday, service, kind, file_name, mime, bytes, sha256, parsed,
				 text, received_at, message_id, imported_at, updated_at, updated_by)
				 VALUES ('d1', '2026-12-06', 'Traditional', 'order', 'placeholder.docx', 'x', 1, 'x', ?, '',
				 '2026-12-01T00:00:00Z', 'm', '2026-12-01T00:00:00Z', '2026-12-01T00:00:00Z', 'Import')`
			)
			.bind(JSON.stringify(parsed))
			.run();
	it('shows the references the order names, and has the pull keep them', async () => {
		await importAll();
		await insert(order);
		const f = await loadFaith(db, '2026-12-04', NOW, 'Sam');
		expect(f.sunday?.date).toBe('2026-12-06');
		expect(f.sunday?.passages.map((p) => p.ref)).toEqual(['Isaiah 40:1-5']);
		expect(await faithRefsFor(db, ['2026-12-04'])).toContain('Isaiah 40:1-5');
	});
	it('says nothing when no order is on file', async () => {
		await importAll();
		const f = await loadFaith(db, '2026-12-04', NOW, 'Sam');
		expect(f.sunday).toBeNull();
	});
});

describe('the Daily Office reader', () => {
	it('builds the office with the day’s psalm from the BCP Psalter and the NIV lesson reference', async () => {
		await importAll();
		const r = await loadOffice(db, '2026-12-06', 'morning', NOW);
		expect(r?.name).toBe('Morning Prayer');
		expect(r?.psalms[0].n).toBe(23);
		expect(r?.lessons).toEqual([{ ref: 'Genesis 1', cached: null }]);
		expect(r?.collect?.title).toBe('Placeholder collect');
		expect(await loadOffice(db, '2026-12-06', 'compline', NOW)).toBeNull();
	});
});
