import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { produceMonitorEvents } from './monitor-events';

const ENV = {
	PUBLIC_ORIGIN: 'https://hub.example.test',
	WATCH_MONITOR_URL: 'https://watch.example.test/live'
};
const at = (n: number) => new Date(Date.UTC(2026, 11, 6, 15, n * 5));

function net(state: { siteUp: boolean; streamUp: boolean }) {
	const asked: { url: string; method?: string }[] = [];
	const f = (async (url: string, init?: RequestInit) => {
		asked.push({ url, method: init?.method });
		const up = url.includes('watch.') ? state.streamUp : state.siteUp;
		return new Response('x', { status: up ? 200 : 503 });
	}) as unknown as typeof fetch;
	return { f, asked };
}

describe('produceMonitorEvents', () => {
	it('asks nothing without a secure address', async () => {
		const db = memoryD1();
		const { f, asked } = net({ siteUp: true, streamUp: true });
		for (const env of [{}, { PUBLIC_ORIGIN: 'http://hub.example.test', WATCH_MONITOR_URL: 'junk' }])
			expect(await produceMonitorEvents({ db, env, now: at(0), fetch: f })).toEqual([]);
		expect(asked).toEqual([]);
	});

	it('speaks after two failures, once, and again when back', async () => {
		const db = memoryD1();
		const state = { siteUp: false, streamUp: true };
		const { f, asked } = net(state);
		const run = (n: number) => produceMonitorEvents({ db, env: ENV, now: at(n), fetch: f });
		expect(await run(0)).toEqual([]);
		const second = await run(1);
		expect(second).toHaveLength(1);
		expect(second[0]).toMatchObject({ kind: 'site-down', room: 'leaders' });
		expect(second[0].key).toContain('site-down');
		expect(second[0].text).not.toContain('example.test');
		expect(await run(2)).toEqual([]);
		state.siteUp = true;
		const back = await run(3);
		expect(back).toHaveLength(1);
		expect(back[0]).toMatchObject({ kind: 'site-up' });
		expect(await run(4)).toEqual([]);
		expect(asked.every((a) => a.method === 'GET')).toBe(true);
	});

	it('does not announce a single blip, and watches the stream page too', async () => {
		const db = memoryD1();
		const state = { siteUp: true, streamUp: false };
		const { f } = net(state);
		const run = (n: number) => produceMonitorEvents({ db, env: ENV, now: at(n), fetch: f });
		await run(0);
		state.streamUp = true;
		expect(await run(1)).toEqual([]);
		state.streamUp = false;
		await run(2);
		const out = await run(3);
		expect(out.map((e) => e.kind)).toEqual(['stream-down']);
	});

	it('treats a timeout as down and never throws', async () => {
		const db = memoryD1();
		const f = (async () => {
			throw new DOMException('timed out', 'TimeoutError');
		}) as unknown as typeof fetch;
		const env = { PUBLIC_ORIGIN: ENV.PUBLIC_ORIGIN };
		await produceMonitorEvents({ db, env, now: at(0), fetch: f });
		const out = await produceMonitorEvents({ db, env, now: at(1), fetch: f });
		expect(out.map((e) => e.kind)).toEqual(['site-down']);
	});
});
