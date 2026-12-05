// Booth links, the pure part: the wire format (both ends refuse anything else), the lamps (words
// always, never red, "not yet" neutral), the live offer (only the next item, never by itself) and
// the recap's stream counts. Also the bridge's own messages and fake Sunday, run through the
// hub's parser, so the two never drift.
import { describe, expect, it } from 'vitest';
import {
	BOOTH_BEAT_MS,
	parseBoothFrame,
	parseBoothMessage,
	productOf,
	shouldForward
} from './booth-protocol.js';
import {
	boothLamps,
	liveOffer,
	streamLine,
	streamSummary,
	titleMatches,
	type BoothRow
} from './booth.js';
import type { LiveItem } from './live-run.js';
import { fakeScript } from '../../bridge/src/adapters/fake.mjs';
import { obsEvent, obsStatus, ppStatus, x32Status } from '../../bridge/src/messages.mjs';

const obs = { type: 'obs.status', connected: true, streaming: true, recording: false, dropped: 0 };

describe('parseBoothMessage', () => {
	it('takes each known shape', () => {
		expect(parseBoothMessage(obs)).toEqual(obs);
		expect(
			parseBoothMessage({ type: 'pp.status', connected: true, presentation: ' Sermon ' })
		).toEqual({ type: 'pp.status', connected: true, presentation: 'Sermon' });
		expect(
			parseBoothMessage({ type: 'x32.status', connected: true, scene: 'Sun', pastorMic: 'muted' })
		).not.toBeNull();
		expect(parseBoothMessage({ type: 'obs.event', event: 'drop', n: 4 })).toEqual({
			type: 'obs.event',
			event: 'drop',
			n: 4
		});
		expect(parseBoothMessage({ type: 'obs.event', event: 'stream-start', n: 9 })).toMatchObject({
			n: 0
		});
	});

	it('refuses anything extra: slide words, levels or names cannot ride along', () => {
		expect(parseBoothMessage({ ...obs, text: 'lyrics' })).toBeNull();
		expect(
			parseBoothMessage({ type: 'pp.status', connected: true, presentation: 'A', slide: 'words' })
		).toBeNull();
		expect(
			parseBoothMessage({
				type: 'x32.status',
				connected: true,
				scene: 'S',
				pastorMic: 'on',
				level: -12
			})
		).toBeNull();
		expect(parseBoothMessage({ type: 'obs.command', action: 'StartStream' })).toBeNull();
		expect(parseBoothMessage([obs])).toBeNull();
		expect(parseBoothMessage(null)).toBeNull();
	});

	it('refuses long or control-character text and bad numbers', () => {
		const long = { type: 'pp.status', connected: true, presentation: 'x'.repeat(81) };
		expect(parseBoothMessage(long)).toBeNull();
		expect(
			parseBoothMessage({ type: 'pp.status', connected: true, presentation: 'a\nb' })
		).toBeNull();
		expect(parseBoothMessage({ ...obs, dropped: -1 })).toBeNull();
		expect(parseBoothMessage({ ...obs, dropped: 1.5 })).toBeNull();
		expect(parseBoothMessage({ ...obs, streaming: 'yes' })).toBeNull();
	});

	it('frames: JSON text only, and short', () => {
		expect(parseBoothFrame(JSON.stringify(obs))).toEqual(obs);
		expect(parseBoothFrame('not json')).toBeNull();
		expect(parseBoothFrame(JSON.stringify(obs) + ' '.repeat(3000))).toBeNull();
		expect(parseBoothFrame(new ArrayBuffer(4))).toBeNull();
	});

	it('names the product', () => {
		expect(productOf(obs as never)).toBe('obs');
		expect(productOf({ type: 'pp.status', connected: true, presentation: '' })).toBe(
			'propresenter'
		);
		expect(productOf({ type: 'x32.status', connected: true, scene: '', pastorMic: 'on' })).toBe(
			'x32'
		);
	});
});

describe('the bridge speaks the same shapes', () => {
	it('every message of the fake Sunday passes the hub parser unchanged', () => {
		for (const step of fakeScript())
			for (const m of step) expect(parseBoothMessage(m), JSON.stringify(m)).toEqual(m);
	});
	it('the builders always make a valid message, even from messy input', () => {
		const made = [
			obsStatus({ connected: true, streaming: true, recording: true, dropped: 2.5 }),
			obsEvent('drop', -3),
			ppStatus({ connected: true, presentation: 'x'.repeat(300) + '\n' }),
			x32Status({ connected: true, scene: 7 as never, pastorMic: 'loud' as never })
		];
		for (const m of made) expect(parseBoothMessage(m), JSON.stringify(m)).toEqual(m);
	});
});

describe('shouldForward (the sidecar)', () => {
	const m = parseBoothMessage(obs)!;
	it('passes events always, a change at once, and the same status once a minute', () => {
		expect(shouldForward({ type: 'obs.event', event: 'drop', n: 1 }, undefined, 0)).toBe(true);
		expect(shouldForward(m, undefined, 0)).toBe(true);
		const last = { json: JSON.stringify(m), at: 1000 };
		expect(shouldForward(m, last, 2000)).toBe(false);
		expect(shouldForward(m, last, 1000 + BOOTH_BEAT_MS)).toBe(true);
		expect(shouldForward({ ...m, streaming: false } as never, last, 2000)).toBe(true);
	});
});

const now = new Date('2026-12-06T15:00:00Z');
const ago = (min: number) => new Date(now.getTime() - min * 60_000).toISOString();
const row = (r: Partial<BoothRow> & Pick<BoothRow, 'product'>): BoothRow => ({
	enabled: true,
	heardAt: ago(0.5),
	state: null,
	stateAt: ago(0.5),
	...r
});

describe('boothLamps', () => {
	it('draws nothing while no link is on', () => {
		expect(boothLamps([row({ product: 'obs', enabled: false })], now)).toBeNull();
	});

	it('says "Not heard from" calmly when the bridge is quiet', () => {
		const [l] = boothLamps([row({ product: 'obs', heardAt: ago(10), state: obs as never })], now)!;
		expect(l).toMatchObject({ tone: 'quiet', readout: 'Not heard from' });
		expect(l.words).toBe('Last heard from 10 min ago');
		const [never] = boothLamps([row({ product: 'x32', heardAt: null })], now)!;
		expect(never.words).toBe('Waiting for the booth PC');
	});

	it('"not open yet" is neutral, never a fault', () => {
		const [l] = boothLamps(
			[
				row({
					product: 'propresenter',
					state: { type: 'pp.status', connected: false, presentation: '' }
				})
			],
			now
		)!;
		expect(l).toMatchObject({ tone: 'quiet', readout: 'Not open yet' });
	});

	it('streaming is ready; dropped frames are amber with the number; nothing is ever red', () => {
		const [ok] = boothLamps([row({ product: 'obs', state: obs as never })], now)!;
		expect(ok).toMatchObject({ tone: 'ok', readout: 'Streaming', words: 'Not recording' });
		const [drop] = boothLamps(
			[row({ product: 'obs', state: { ...obs, dropped: 40 } as never })],
			now
		)!;
		expect(drop).toMatchObject({ tone: 'warn', words: 'Not recording, 40 frames dropped' });
		const [idle] = boothLamps(
			[row({ product: 'obs', state: { ...obs, streaming: false } as never })],
			now
		)!;
		expect(idle).toMatchObject({ tone: 'ok', readout: 'Ready', words: 'Not streaming yet' });
		for (const l of [ok, drop, idle]) expect(['ok', 'warn', 'quiet']).toContain(l.tone);
	});

	it('every lamp carries a word, a line and its semantic', () => {
		const lamps = boothLamps(
			[
				row({ product: 'obs', state: obs as never }),
				row({
					product: 'propresenter',
					state: { type: 'pp.status', connected: true, presentation: 'Sermon' }
				}),
				row({
					product: 'x32',
					state: { type: 'x32.status', connected: true, scene: 'Sun', pastorMic: 'muted' }
				})
			],
			now
		)!;
		expect(lamps.map((l) => l.sem)).toEqual(['booth-obs', 'booth-pp', 'booth-desk']);
		expect(lamps[1].words).toBe('On screen: Sermon');
		expect(lamps[2].words).toBe("Scene: Sun, pastor's mic muted");
		for (const l of lamps) expect(l.readout && l.words && l.label).toBeTruthy();
	});
});

const item = (title: string, n: number, detail?: string): LiveItem =>
	({ title, n, section: 'S', kind: 'other', cues: {}, detail }) as unknown as LiveItem;
const items = [
	item('Welcome', 1),
	item('Hymn', 2, 'Amazing Grace'),
	item('Reading', 3),
	item('Sermon', 4),
	item('Closing song', 5)
];

describe('liveOffer', () => {
	it('offers the next item when the slides name it', () => {
		expect(liveOffer({ items, current: 2, standby: null }, 'Sermon')).toEqual({
			from: 2,
			to: 3,
			title: 'Sermon'
		});
		expect(liveOffer({ items, current: 0, standby: null }, 'Amazing Grace (v2)')).toMatchObject({
			to: 1
		});
	});

	it('follows the standby item, and offers nothing for the item on now or a later one', () => {
		expect(liveOffer({ items, current: 0, standby: 3 }, 'Sermon')).toMatchObject({ to: 3 });
		expect(liveOffer({ items, current: 3, standby: null }, 'Sermon')).toBeNull();
		expect(liveOffer({ items, current: 0, standby: null }, 'Sermon')).toBeNull();
		expect(liveOffer({ items, current: 4, standby: null }, 'Closing song')).toBeNull();
		expect(liveOffer({ items, current: 2, standby: null }, null)).toBeNull();
	});

	it('matches whole words only, never a fragment', () => {
		expect(titleMatches(items[3], 'Sermon - Dec 6')).toBe(true);
		expect(titleMatches(items[3], 'Ser')).toBe(false);
		expect(titleMatches(item('Prayer', 1), 'Prayers of the people')).toBe(false);
		expect(titleMatches(item('Song & response', 1), 'song and response')).toBe(true);
	});
});

describe('streamSummary', () => {
	const at = (h: number, m: number) =>
		`2026-12-06T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00.000Z`;
	it('counts minutes from start to stop, the starts and the frames dropped', () => {
		const s = streamSummary([
			{ at: at(14, 25), kind: 'stream-start', n: 0 },
			{ at: at(14, 50), kind: 'drop', n: 12 },
			{ at: at(15, 37), kind: 'stream-stop', n: 0 }
		])!;
		expect(s).toEqual({ minutes: 72, starts: 1, dropped: 12, open: false });
		expect(streamLine(s)).toBe('The stream ran 1h 12m, 12 frames dropped.');
	});
	it('says when it ran in parts, with no drops, or was left on', () => {
		const s = streamSummary([
			{ at: at(14, 0), kind: 'stream-start', n: 0 },
			{ at: at(14, 30), kind: 'stream-stop', n: 0 },
			{ at: at(14, 35), kind: 'stream-start', n: 0 }
		])!;
		expect(streamLine(s)).toBe(
			'The stream ran 30m in 2 parts, no dropped frames. It was not stopped from OBS at the end.'
		);
	});
	it('no stream, no line', () => {
		expect(streamSummary([{ at: at(9, 0), kind: 'record-start', n: 0 }])).toBeNull();
	});
});
