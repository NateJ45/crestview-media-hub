// "Did this guide help?": counts only, one answer per network per guide per day, live guides
// only, and the picture sizes stored with each upload. Over the real migrations (node:sqlite).
import { beforeEach, describe, expect, it } from 'vitest';
import { helpfulSummary } from '#lib/wiki/helpful.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { reportData } from './report-data';
import { listHelpful, recordHelpful } from './wiki-helpful';
import { archivePage, assetIdsIn, assetSizes, createPage, putAsset } from './wiki';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

async function guide(title: string) {
	const r = await createPage(db, { title, body: `About ${title}.` }, 'Sam');
	if (!r.ok) throw new Error(JSON.stringify(r));
	return r.page;
}

describe('recordHelpful', () => {
	it('counts a Yes or No per guide per day and keeps no one', async () => {
		const a = await guide('Mic check');
		const day = '2026-11-22';
		expect(await recordHelpful(db, { page: a.id, answer: 'yes' }, '203.0.113.1', day)).toBe(
			'counted'
		);
		expect(await recordHelpful(db, { page: a.id, answer: 'no' }, '203.0.113.2', day)).toBe(
			'counted'
		);
		expect(await recordHelpful(db, { page: a.id, answer: 'no' }, '203.0.113.3', day)).toBe(
			'counted'
		);
		expect(await listHelpful(db, '2026-11-01')).toEqual([{ day, pageId: a.id, yes: 1, no: 2 }]);
		const cols = (t: string) =>
			(db.raw.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
		expect(cols('wiki_helpful')).toEqual(['day', 'page_id', 'answer', 'n']);
		expect(cols('wiki_helpful_seen')).toEqual(['day', 'key']);
		const keys = db.raw.prepare(`SELECT key FROM wiki_helpful_seen`).all() as { key: string }[];
		expect(keys).toHaveLength(3);
		expect(keys.every((k) => /^[0-9a-f]{32}$/.test(k.key))).toBe(true);
	});

	it('takes one answer per network per guide per day', async () => {
		const a = await guide('Mic check');
		const b = await guide('Black screen');
		const ip = '198.51.100.7';
		const d1 = '2026-11-22';
		const d2 = '2026-11-23';
		expect(await recordHelpful(db, { page: a.id, answer: 'yes' }, ip, d1)).toBe('counted');
		expect(await recordHelpful(db, { page: a.id, answer: 'yes' }, ip, d1)).toBe('repeat');
		expect(await recordHelpful(db, { page: a.id, answer: 'no' }, ip, d1)).toBe('repeat');
		expect(await recordHelpful(db, { page: b.id, answer: 'no' }, ip, d1)).toBe('counted');
		expect(await recordHelpful(db, { page: a.id, answer: 'yes' }, ip, d2)).toBe('counted');
		// Yesterday's guard rows are gone once today is answered.
		const days = db.raw.prepare(`SELECT DISTINCT day FROM wiki_helpful_seen`).all();
		expect(days).toEqual([{ day: d2 }]);
		const listed = await listHelpful(db, '2026-11-01');
		expect(listed).toHaveLength(3);
		expect(listed[2]).toEqual({ day: d2, pageId: a.id, yes: 1, no: 0 });
		expect(listed).toEqual(
			expect.arrayContaining([
				{ day: d1, pageId: a.id, yes: 1, no: 0 },
				{ day: d1, pageId: b.id, yes: 0, no: 1 }
			])
		);
	});

	it('stores nothing for an unknown answer, an unknown guide or an archived one', async () => {
		const a = await guide('Mic check');
		const ip = '192.0.2.9';
		const day = '2026-11-22';
		expect(await recordHelpful(db, { page: a.id, answer: 'maybe' }, ip, day)).toBe('bad');
		expect(await recordHelpful(db, { page: 'nope', answer: 'yes' }, ip, day)).toBe('bad');
		expect(await recordHelpful(db, { page: 'x OR 1=1', answer: 'yes' }, ip, day)).toBe('bad');
		expect(await recordHelpful(db, null, ip, day)).toBe('bad');
		await archivePage(db, a.id, 'Sam');
		expect(await recordHelpful(db, { page: a.id, answer: 'yes' }, ip, day)).toBe('bad');
		expect(await listHelpful(db, '2026-01-01')).toEqual([]);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM wiki_helpful_seen`).get()).toEqual({ n: 0 });
	});

	it('reaches /admin/report with the live guides to name them', async () => {
		const a = await guide('Mic check');
		await recordHelpful(db, { page: a.id, answer: 'no' }, '192.0.2.1', '2026-11-22');
		const r = await reportData(db, '2026-11-22');
		expect(r.helpful).toEqual([{ day: '2026-11-22', pageId: a.id, yes: 0, no: 1 }]);
		expect(r.guides).toEqual([{ id: a.id, title: 'Mic check', slug: a.slug }]);
	});
});

describe('helpfulSummary', () => {
	const guides = [
		{ id: 'a', title: 'Mic check', slug: 'sound/mic' },
		{ id: 'b', title: 'Black screen', slug: 'troubleshooting/black' },
		{ id: 'c', title: 'ATEM', slug: 'cameras/atem' }
	];
	const rows = [
		{ day: '2026-11-20', pageId: 'a', yes: 3, no: 0 },
		{ day: '2026-11-21', pageId: 'b', yes: 1, no: 2 },
		{ day: '2026-11-22', pageId: 'c', yes: 3, no: 1 },
		{ day: '2026-11-22', pageId: 'gone', yes: 9, no: 9 },
		{ day: '2026-08-01', pageId: 'a', yes: 50, no: 50 }
	];

	it('sums the period, most helpful first, and lists every guide with a No', () => {
		const s = helpfulSummary(rows, guides, '2026-11-22', 30);
		expect([s.yes, s.no]).toEqual([7, 3]);
		expect(s.helpful.map((g) => [g.id, g.yes])).toEqual([
			['a', 3],
			['c', 3],
			['b', 1]
		]);
		expect(s.improve.map((g) => [g.id, g.no])).toEqual([
			['b', 2],
			['c', 1]
		]);
	});

	it('is empty with no answers, and caps the helpful list', () => {
		expect(helpfulSummary([], guides, '2026-11-22', 30)).toEqual({
			yes: 0,
			no: 0,
			helpful: [],
			improve: []
		});
		expect(helpfulSummary(rows, guides, '2026-11-22', 30, 1).helpful).toHaveLength(1);
		expect(helpfulSummary(rows, guides, '2026-11-22', 365).yes).toBe(57);
	});
});

describe('picture sizes', () => {
	it('stores width and height with an upload and finds them by address', async () => {
		const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
		const png = Uint8Array.from([
			0x89,
			0x50,
			0x4e,
			0x47,
			13,
			10,
			26,
			10,
			...be32(13),
			0x49,
			0x48,
			0x44,
			0x52,
			...be32(800),
			...be32(600),
			8,
			6,
			0,
			0,
			0
		]);
		const odd = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
		const a = await putAsset(db, { name: 'desk.png', mime: 'image/png', bytes: png }, 'Sam');
		const b = await putAsset(db, { name: 'odd.png', mime: 'image/png', bytes: odd }, 'Sam');
		if (!a.ok || !b.ok) throw new Error('upload failed');
		const body = `![Desk](${a.url})\n\n![Odd](${b.url})\n\n![Again](${a.url})`;
		expect(assetIdsIn(body)).toEqual([a.id, b.id]);
		expect(await assetSizes(db, assetIdsIn(body))).toEqual({
			[a.url]: { width: 800, height: 600 }
		});
		expect(await assetSizes(db, [])).toEqual({});
	});
});
