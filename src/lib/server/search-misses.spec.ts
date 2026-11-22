// Searches that found nothing: words and counts only, names on the Roster dropped. Fixture
// rota (placeholder names) over the real migrations.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { cleanMiss, recordMiss, rosterNameWords, topMisses } from './search-misses';

let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

describe('cleanMiss', () => {
	const names = new Set(['sam', 'example']);
	it('folds, drops names, numbers alone and one-letter words', () => {
		expect(cleanMiss('Hazer FLUID', names)).toBe('hazer fluid');
		expect(cleanMiss('Sam Example phone', names)).toBe('phone');
		expect(cleanMiss('call 5551234 a', names)).toBe('call');
		expect(cleanMiss('Sam', names)).toBe('');
	});

	it('keeps at most six words and sixty letters', () => {
		expect(cleanMiss('one two three four five six seven', names).split(' ')).toHaveLength(6);
		expect(cleanMiss('x'.repeat(300), names).length).toBeLessThanOrEqual(60);
	});
});

describe('recordMiss and topMisses', () => {
	it('knows the Roster names', async () => {
		const words = await rosterNameWords(db);
		expect(words.has('pat')).toBe(true);
		expect(words.has('example')).toBe(true);
	});

	it('counts the words per day, never a name, and lists the most searched first', async () => {
		expect(await recordMiss(db, 'hazer fluid', '2026-11-20')).toBe(true);
		expect(await recordMiss(db, 'Hazer  fluid', '2026-11-21')).toBe(true);
		expect(await recordMiss(db, 'dmx', '2026-11-21')).toBe(true);
		expect(await recordMiss(db, 'Pat Example', '2026-11-21')).toBe(false);
		expect(await recordMiss(db, { q: 'not a string' }, '2026-11-21')).toBe(false);
		const rows = await topMisses(db, '2026-11-01');
		expect(rows).toEqual([
			{ words: 'hazer fluid', n: 2, last: '2026-11-21' },
			{ words: 'dmx', n: 1, last: '2026-11-21' }
		]);
		const raw = db.raw.prepare('SELECT * FROM search_misses').all();
		expect(JSON.stringify(raw)).not.toMatch(/pat/i);
		expect(await topMisses(db, '2026-11-21')).toHaveLength(2);
	});
});
