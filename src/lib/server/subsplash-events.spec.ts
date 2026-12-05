import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { produceSubsplashEvents } from './subsplash-events';
import type { ProducerCtx } from './hub-events';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const NOW = new Date('2026-12-13T14:32:00Z');
const noFetch = (async () => {
	throw new Error('no network expected');
}) as unknown as typeof fetch;
const ctx = (now = NOW): ProducerCtx => ({ db, env: {}, now, fetch: noFetch });

function put(kind: 'sermon' | 'live', id: string, title: string, startsAt: string | null = null) {
	db.raw
		.prepare(
			`INSERT INTO subsplash_items (kind, id, position, title, day, starts_at, fetched_at)
			 VALUES (?, ?, 0, ?, ?, ?, 'now')`
		)
		.run(kind, id, title, kind === 'sermon' ? '2026-12-06' : null, startsAt);
}

describe('produceSubsplashEvents', () => {
	it('does nothing with no rows', async () => {
		expect(await produceSubsplashEvents(ctx())).toEqual([]);
	});

	it('records the first set silently, then tells a new sermon once', async () => {
		put('sermon', 's1', 'Placeholder Sermon One');
		expect(await produceSubsplashEvents(ctx())).toEqual([]);
		expect(await produceSubsplashEvents(ctx())).toEqual([]);
		put('sermon', 's2', 'Placeholder Sermon Two');
		const out = await produceSubsplashEvents(ctx());
		expect(out).toHaveLength(1);
		expect(out[0]).toMatchObject({
			kind: 'sermon-up',
			room: 'leaders',
			href: '/watch',
			key: 'sermon-up:s2'
		});
		expect(out[0].text).toContain('Placeholder Sermon Two');
		expect(await produceSubsplashEvents(ctx())).toEqual([]);
	});

	it('tells the crew when a live time started in the last few minutes', async () => {
		put('sermon', 's1', 'Placeholder Sermon One');
		put('live', 'l1', 'Sunday Service', '2026-12-13T14:30:00Z');
		put('live', 'l2', 'Later Service', '2026-12-13T16:00:00Z');
		put('live', 'l3', 'Long Ago', '2026-12-13T10:00:00Z');
		const out = await produceSubsplashEvents(ctx());
		const live = out.filter((e) => e.kind === 'live-now');
		expect(live).toHaveLength(1);
		expect(live[0]).toMatchObject({ room: 'crew', key: 'live-now:l1:2026-12-13T14:30:00Z' });
		const again = await produceSubsplashEvents(ctx(new Date(NOW.getTime() + 60_000)));
		expect(again.find((e) => e.kind === 'live-now')?.key).toBe(live[0].key);
		for (const e of out) expect(e.text).not.toContain('\u2014');
	});

	it('never throws when the table is missing', async () => {
		db.raw.exec('DROP TABLE subsplash_items');
		expect(await produceSubsplashEvents(ctx())).toEqual([]);
	});
});
