// The monthly song line over the real migrations. Invented titles only.
import { beforeEach, describe, expect, it } from 'vitest';
import { inSummaryWindow, previousMonth, summaryText } from '#lib/song-summary.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { produceSongSummary, songMonthCounts } from './song-summary';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const AT = '2026-01-01T00:00:00.000Z';
async function song(id: string, archived = false) {
	await db
		.prepare(
			`INSERT INTO songs (id, title, title_key, created_at, created_by, updated_at, updated_by, archived_at)
			 VALUES (?1, ?2, ?2, ?3, 'x', ?3, 'x', ?4)`
		)
		.bind(id, `Invented ${id}`, AT, archived ? AT : null)
		.run();
}
async function use(
	id: string,
	songId: string,
	date: string,
	service: string,
	streamed = 0,
	recorded = 0
) {
	await db
		.prepare(
			`INSERT INTO song_uses (id, song_id, service_date, service, streamed, recorded, created_at, created_by, updated_at, updated_by)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'x', ?7, 'x')`
		)
		.bind(id, songId, date, service, streamed, recorded, AT)
		.run();
}
const ctx = (iso: string) => ({ db, env: {}, now: new Date(iso), fetch });

describe('pure helpers', () => {
	it('window, previous month and words', () => {
		expect(inSummaryWindow('2026-12-03')).toBe(true);
		expect(inSummaryWindow('2026-12-04')).toBe(false);
		expect(previousMonth('2026-01-02')).toBe('2025-12');
		expect(previousMonth('2026-03-01')).toBe('2026-02');
		expect(
			summaryText({ songs: 0, uses: 0, services: 0, streamed: 0, recorded: 0, firstTime: 0 })
		).toBe('');
		expect(
			summaryText({ songs: 1, uses: 1, services: 1, streamed: 0, recorded: 0, firstTime: 0 })
		).toContain('1 different song across 1 service.');
	});
});

describe('produceSongSummary', () => {
	beforeEach(async () => {
		await song('a');
		await song('b');
		await song('gone', true);
		await use('u1', 'a', '2026-11-02', 'Traditional', 1, 0);
		await use('u2', 'b', '2026-11-02', 'Traditional', 1, 1);
		await use('u3', 'a', '2026-11-09', 'Contemporary', 0, 0);
		await use('u4', 'gone', '2026-11-09', 'Contemporary', 1, 0);
		await use('u5', 'b', '2026-10-26', 'Traditional', 1, 0);
	});

	it('counts live rows of the month, with first-time songs', async () => {
		expect(await songMonthCounts(db, '2026-11')).toEqual({
			songs: 2,
			uses: 3,
			services: 2,
			streamed: 2,
			recorded: 1,
			firstTime: 1
		});
	});

	it('tells once, in the first days of the month, counts only', async () => {
		expect(await produceSongSummary(ctx('2026-12-10T15:00:00Z'))).toEqual([]);
		const [e] = await produceSongSummary(ctx('2026-12-02T15:00:00Z'));
		expect(e).toMatchObject({
			key: 'song-summary:2026-11',
			kind: 'song-summary',
			room: 'leaders',
			href: '/admin/report?show=songs'
		});
		expect(e.text).toContain('2 different songs across 2 services, 2 streamed, 1 recorded');
		expect(e.text).not.toContain('Invented');
		expect(await produceSongSummary(ctx('2026-12-03T15:00:00Z'))).toEqual([]);
	});

	it('says nothing for an empty month', async () => {
		expect(await produceSongSummary(ctx('2027-02-01T15:00:00Z'))).toEqual([]);
	});
});
