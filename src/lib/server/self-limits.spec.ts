// Per-person daily caps over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { SELF_LIMITS, takeSelfLimit } from './self-limits';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('per-person daily caps', () => {
	it('lets exactly the cap through, even when the calls arrive at once', async () => {
		const cap = SELF_LIMITS.away;
		const all = await Promise.all(
			Array.from({ length: cap + 5 }, () => takeSelfLimit(db, 'away', 'Pat', '2026-12-04'))
		);
		expect(all.filter(Boolean)).toHaveLength(cap);
	});

	it('is per person, per kind and per day', async () => {
		for (let i = 0; i < SELF_LIMITS.push; i++)
			expect(await takeSelfLimit(db, 'push', 'Pat', '2026-12-04')).toBe(true);
		expect(await takeSelfLimit(db, 'push', 'Pat', '2026-12-04')).toBe(false);
		expect(await takeSelfLimit(db, 'push', 'Sam', '2026-12-04')).toBe(true);
		expect(await takeSelfLimit(db, 'away', 'Pat', '2026-12-04')).toBe(true);
		expect(await takeSelfLimit(db, 'push', 'Pat', '2026-12-05')).toBe(true);
	});

	it('never stores the name, and forgets old days', async () => {
		await takeSelfLimit(db, 'usage', 'Pat', '2026-11-01');
		await takeSelfLimit(db, 'usage', 'Pat', '2026-12-04');
		const rows = db.raw.prepare(`SELECT * FROM self_limits`).all() as Record<string, unknown>[];
		expect(JSON.stringify(rows)).not.toContain('Pat');
		expect(rows.map((r) => r.day)).toEqual(['2026-12-04']);
	});
});
