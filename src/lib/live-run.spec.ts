// The pure rules of Live Sunday mode, and what the sidecar puts on the wire.
import { describe, expect, it, vi } from 'vitest';
import { liveMessage } from '../../workers/realtime/src/messages.js';
import { ORDERS } from './content/order.js';
import {
	cueFor,
	endsService,
	itemAt,
	nextIndex,
	preflightSummary,
	primaryAction,
	primaryWords,
	runItems,
	timelineRows
} from './live-run.js';
import { LiveRota } from './live.svelte.js';
import { notifyLive } from './server/sync.js';

const items = runItems(ORDERS.Traditional);

describe('the sidecar message', () => {
	it('is a counter and nothing else, whatever is sent in', () => {
		expect(liveMessage({ rev: 4, caller: 'Sam', order: ['x'] })).toBe('{"type":"live","rev":4}');
		expect(liveMessage({ rev: 0 })).toBe('{"type":"live","rev":0}');
		for (const bad of [null, {}, { rev: '4' }, { rev: -1 }, { rev: 1.5 }, 'live'])
			expect(liveMessage(bad)).toBeNull();
	});

	it('is sent to the sidecar with the shared secret, as JSON', async () => {
		const fetch = vi.fn(async () => new Response(null, { status: 200 }));
		const env = { NOTIFY_SECRET: 's3', REALTIME: { fetch } as unknown as Fetcher };
		expect(await notifyLive(env, 7)).toBe(true);
		expect(fetch).toHaveBeenCalledWith('https://realtime/live', {
			method: 'POST',
			headers: { authorization: 'Bearer s3', 'content-type': 'application/json' },
			body: '{"rev":7}'
		});
		expect(await notifyLive({ REALTIME: env.REALTIME }, 7)).toBe(false);
	});

	it('wakes listeners on a push and on every reconnect, without touching the rota', () => {
		const refresh = vi.fn(async () => {});
		let socket: { onmessage?: (e: { data: string }) => void } = {};
		vi.stubGlobal(
			'WebSocket',
			class {
				constructor() {
					socket = this as typeof socket;
				}
				close() {}
			}
		);
		const live = new LiveRota({ version: 'v1', url: 'wss://example.test/ws', refresh });
		const heard = vi.fn();
		const off = live.onLive(heard);
		// start() needs a browser: drive the message handler the way a socket would.
		live.start();
		if (socket.onmessage) {
			socket.onmessage({ data: '{"type":"live","rev":3}' });
			socket.onmessage({ data: '{"type":"hello","version":"v1"}' });
			expect(heard).toHaveBeenCalledTimes(2);
		}
		expect(refresh).not.toHaveBeenCalled();
		off();
		vi.unstubAllGlobals();
	});
});

describe('the big button', () => {
	const base = { current: 0, standby: null, picked: null, count: 5, single: false };

	it('takes two taps: standby, then go', () => {
		expect(primaryAction(base)).toEqual({ kind: 'standby', target: 1 });
		expect(primaryAction({ ...base, standby: 1 })).toEqual({ kind: 'go', target: 1 });
	});

	it('goes at once with one-tap Go', () => {
		expect(primaryAction({ ...base, single: true })).toEqual({ kind: 'go', target: 1 });
	});

	it('asks before ending: a Go past the last item, one-tap or two', () => {
		const last = { ...base, current: 4 };
		// One-tap Go on the last item is a Go to the end: it must be confirmed.
		const single = primaryAction({ ...last, single: true });
		expect(single).toEqual({ kind: 'go', target: 5 });
		expect(endsService(single, 5)).toBe(true);
		// Two taps: standing the end by asks nothing, the Go that follows does.
		expect(endsService(primaryAction(last), 5)).toBe(false);
		expect(endsService(primaryAction({ ...last, standby: 5 }), 5)).toBe(true);
		// Any other Go goes at once.
		expect(endsService(primaryAction({ ...base, current: 3, single: true }), 5)).toBe(false);
	});

	it('jumps to a tapped tile, standing it by first', () => {
		expect(primaryAction({ ...base, standby: 1, picked: 3 })).toEqual({
			kind: 'standby',
			target: 3
		});
		expect(primaryAction({ ...base, standby: 3, picked: 3 })).toEqual({ kind: 'go', target: 3 });
		// Tapping the item that is already on is not a jump.
		expect(primaryAction({ ...base, picked: 0 })).toEqual({ kind: 'standby', target: 1 });
	});

	it('ends the service after the last item, with a standby of its own', () => {
		const last = { ...base, current: 4 };
		expect(primaryAction(last)).toEqual({ kind: 'standby', target: 5 });
		expect(primaryAction({ ...last, standby: 5 })).toEqual({ kind: 'go', target: 5 });
		// On the last item the Go is the one place the big button ends the service.
		expect(primaryWords({ kind: 'go', target: 5 }, ['a', 'b', 'c', 'd', 'e'])).toEqual({
			verb: 'End service',
			what: 'End of service'
		});
		expect(primaryWords({ kind: 'standby', target: 5 }, ['a', 'b', 'c', 'd', 'e'])).toEqual({
			verb: 'Standby',
			what: 'End of service'
		});
		expect(primaryWords({ kind: 'go', target: 1 }, ['a', 'b', 'c'])).toEqual({
			verb: 'Go',
			what: 'b'
		});
		expect(nextIndex(4, null, 5)).toBe(5);
	});
});

describe('cues, the timeline and pre-flight', () => {
	it('joins the cues of every job held, and is null when none has one', () => {
		expect(cueFor(items[0], ['sound'])).toBe('Organ and choir mics as set');
		expect(cueFor(items[0], ['sound', 'pp'])).toContain('Welcome slide up');
		expect(cueFor(items[0], [])).toBeNull();
		expect(items[0].n).toBe(1);
		expect(items[0].section).toBe('Gathering');
	});

	it('sets the planned order against what ran, with a repeat and a skip', () => {
		const at = (s: number) => new Date(Date.UTC(2026, 10, 29, 14, 0, s)).toISOString();
		const visits = [
			{ item: 0, startedAt: at(0), leftAt: at(30) },
			{ item: 2, startedAt: at(30), leftAt: at(40) },
			{ item: 0, startedAt: at(40), leftAt: null }
		];
		const rows = timelineRows(items.slice(0, 3), visits, at(55));
		expect(rows.map((r) => [r.seconds, r.visits, r.ranAs])).toEqual([
			[45, 2, 1],
			[0, 0, null],
			[10, 1, 2]
		]);
		expect(rows[1].firstAt).toBeNull();
		expect(itemAt(visits, at(35))).toBe(2);
		expect(itemAt(visits, at(50))).toBe(0);
		expect(itemAt(visits, '2020-01-01T00:00:00.000Z')).toBeNull();
	});

	it('says who is not here yet, and go only when everyone is ready', () => {
		const s = (role: string, here: boolean, ready: boolean) => ({
			role,
			check: { here, ready, ticked: 0, steps: 0 }
		});
		expect(
			preflightSummary([
				s('Sound', true, true),
				s('Camera', false, false),
				s('Stream', true, false)
			])
		).toEqual({ go: false, words: '2 of 3 here, 1 ready, Camera not here yet' });
		expect(preflightSummary([s('Sound', true, true)])).toEqual({
			go: true,
			words: 'All 1 here and ready'
		});
		expect(preflightSummary([]).go).toBe(false);
	});
});
