// The pure parts of scripts/wiki-seed.mjs, plus the SQL it writes run against the real schema.
import { describe, expect, it } from 'vitest';
import {
	CHUNK_BYTES,
	assetIdFor,
	assetSql,
	asList,
	mimeFor,
	pageSql,
	parentSlugFor,
	parseFrontmatter,
	referencedAssets,
	rewriteImages,
	slugFor,
	sqlString
} from '../../../scripts/wiki-seed-lib.mjs';
import { memoryD1 } from '../server/d1-sqlite.testutil';

describe('parseFrontmatter', () => {
	it('reads scalars, inline lists, dash lists and blocks, and returns the body', () => {
		const { meta, body } = parseFrontmatter(
			[
				'---',
				'title: "Desk basics: the short one"',
				'area: sound',
				'order: 3',
				"summary: 'Sam''s quick start'",
				'jobs: [sound, "pp"]',
				'symptoms:',
				'  - no sound from the mic',
				'  - "hum, buzz"',
				'ask: >',
				'  Ask Pat',
				'  or Jordan',
				'sources: [a.docx]',
				'---',
				'',
				'# Body',
				''
			].join('\r\n')
		);
		expect(meta.title).toBe('Desk basics: the short one');
		expect(meta.order).toBe('3');
		expect(meta.summary).toBe("Sam's quick start");
		expect(asList(meta.jobs)).toEqual(['sound', 'pp']);
		expect(asList(meta.symptoms)).toEqual(['no sound from the mic', 'hum, buzz']);
		expect(meta.ask).toBe('Ask Pat or Jordan');
		expect(body).toBe('# Body\n');
	});

	it('copes with no frontmatter and an empty list', () => {
		expect(parseFrontmatter('Just text')).toEqual({ meta: {}, body: 'Just text' });
		expect(asList(parseFrontmatter('---\njobs: []\n---\nx').meta.jobs)).toEqual([]);
		expect(asList(undefined)).toEqual([]);
	});

	it('keeps check flags as a list', () => {
		const { meta } = parseFrontmatter(
			'---\ntitle: T\ncheck:\n  - confirm the model name\n  - ask Pat\n---\nx'
		);
		expect(asList(meta.check)).toEqual(['confirm the model name', 'ask Pat']);
	});
});

describe('slugs', () => {
	it('derives slugs and parents', () => {
		expect(slugFor('sound/desk-basics.md')).toBe('sound/desk-basics');
		expect(slugFor('sound\\index.md')).toBe('sound');
		expect(slugFor('index.md')).toBe('');
		const all = new Set(['sound', 'sound/desk-basics', 'stream/setup/obs']);
		expect(parentSlugFor('sound/desk-basics', all)).toBe('sound');
		expect(parentSlugFor('sound', all)).toBeNull();
		// no page for the folder: the nearest page above it, or none
		expect(parentSlugFor('stream/setup/obs', all)).toBeNull();
		expect(parentSlugFor('sound/a/b', all)).toBe('sound');
	});
});

describe('images', () => {
	const ids = new Map([
		['Desk photo.png', 'abc123'],
		['rack.svg', 'def456']
	]);
	it('finds and rewrites asset paths', () => {
		const body =
			'![a](assets/Desk%20photo.png)\n\n![b](../assets/rack.svg "Rack")\n\n![c](<assets/Desk photo.png>)\n\n![d](assets/missing.png)\n\n[e](https://example.com/assets/x.png)';
		expect([...referencedAssets(body)].sort()).toEqual([
			'Desk photo.png',
			'missing.png',
			'rack.svg'
		]);
		const out = rewriteImages(body, ids);
		expect(out).toContain('![a](/wiki/asset/abc123)');
		expect(out).toContain('![b](/wiki/asset/def456 "Rack")');
		expect(out).toContain('![c](/wiki/asset/abc123)');
		expect(out).toContain('![d](assets/missing.png)');
		expect(out).toContain('(https://example.com/assets/x.png)');
	});
	it('knows image types and makes a stable id', () => {
		expect(mimeFor('A.PNG')).toBe('image/png');
		expect(mimeFor('a.pdf')).toBeNull();
		const id = assetIdFor(new Uint8Array([1, 2, 3]));
		expect(id).toMatch(/^[0-9a-f]{24}$/);
		expect(assetIdFor(new Uint8Array([1, 2, 3]))).toBe(id);
	});
});

describe('sqlString', () => {
	it('doubles quotes and drops NULs', () => {
		expect(sqlString('Sam\'s "desk"')).toBe(`'Sam''s "desk"'`);
		expect(sqlString('a\0b')).toBe("'ab'");
		expect(sqlString("'; DROP TABLE x; --")).toBe("'''; DROP TABLE x; --'");
	});
});

describe('the SQL it writes', () => {
	const NOW1 = '2026-11-21T10:00:00.000Z';
	const NOW2 = '2026-11-22T10:00:00.000Z';
	const page = (over: Record<string, unknown> = {}) => ({
		slug: 'sound/desk',
		parentSlug: 'sound',
		position: 1,
		title: "Sam's desk",
		summary: 'Quick start',
		area: 'sound',
		jobs: ['sound'],
		symptoms: ['hum'],
		ask: 'Pat',
		body: "Body with a quote: 'x' and ![a](/wiki/asset/abc)",
		...over
	});
	const run = (db: ReturnType<typeof memoryD1>, sql: string[]) => db.raw.exec(sql.join('\n'));
	const row = (db: ReturnType<typeof memoryD1>, slug: string) =>
		db.raw.prepare('SELECT * FROM wiki_pages WHERE slug = ?').get(slug) as Record<string, unknown>;
	const revs = (db: ReturnType<typeof memoryD1>) =>
		db.raw.prepare('SELECT * FROM wiki_revisions ORDER BY id').all() as Record<string, unknown>[];

	const root = {
		...page(),
		slug: 'sound',
		parentSlug: null,
		title: 'Sound',
		body: 'Hi',
		position: 0
	};

	it('imports pages with parents and one revision each', () => {
		const db = memoryD1();
		run(db, [...pageSql(root, NOW1), ...pageSql(page(), NOW1)]);
		const child = row(db, 'sound/desk');
		expect(child.parent_id).toBe(row(db, 'sound').id);
		expect(child.updated_by).toBe('Import');
		expect(child.title).toBe("Sam's desk");
		expect(JSON.parse(child.jobs as string)).toEqual(['sound']);
		expect(revs(db)).toHaveLength(2);
		expect(revs(db)[1].note).toBe("Imported from the team's guides");
		expect(JSON.parse(revs(db)[1].meta as string).area).toBe('sound');
	});

	it('overwrites an untouched import but not a page someone edited, unless forced', () => {
		const db = memoryD1();
		run(db, pageSql(page(), NOW1));
		run(db, pageSql(page({ body: 'Second import' }), NOW2));
		expect(row(db, 'sound/desk').body).toBe('Second import');
		expect(revs(db)).toHaveLength(2);

		db.raw.exec(
			`UPDATE wiki_pages SET updated_by = 'Sam', body = 'Hand edit' WHERE slug = 'sound/desk'`
		);
		run(db, pageSql(page({ body: 'Third import' }), '2026-11-23T10:00:00.000Z'));
		expect(row(db, 'sound/desk').body).toBe('Hand edit');
		expect(revs(db)).toHaveLength(2); // no revision for a write that did not happen

		run(db, pageSql(page({ body: 'Forced' }), '2026-11-24T10:00:00.000Z', true));
		expect(row(db, 'sound/desk').body).toBe('Forced');
		expect(row(db, 'sound/desk').updated_by).toBe('Import');
		expect(revs(db)).toHaveLength(3);
	});

	it('writes a big image in pieces that add up to the original', () => {
		const db = memoryD1();
		const bytes = new Uint8Array(CHUNK_BYTES * 2 + 123).map((_, i) => i % 251);
		const asset = { id: assetIdFor(bytes), name: 'big.png', mime: 'image/png', bytes };
		const sql = assetSql(asset, NOW1);
		expect(sql).toHaveLength(3);
		expect(sql.every((s) => s.length < 100_000)).toBe(true);
		run(db, sql);
		run(db, sql); // running it again changes nothing
		const got = db.raw.prepare('SELECT bytes, size FROM wiki_assets').all() as {
			bytes: Uint8Array;
			size: number;
		}[];
		expect(got).toHaveLength(1);
		expect(got[0].size).toBe(bytes.length);
		expect(Buffer.from(got[0].bytes).equals(Buffer.from(bytes))).toBe(true);
	});
});
