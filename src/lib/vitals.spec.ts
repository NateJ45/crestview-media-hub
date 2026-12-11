// The speed reporter's pure parts: one session in four, decided once and kept; the device class;
// the connection; and the queue that drops what the server would refuse.
import { describe, expect, it } from 'vitest';
import { SPEED_MAX_BATCH } from './speed';
import { SAMPLE_RATE, SpeedQueue, deviceClass, inSample, netOf } from './vitals';

const memory = () => {
	const m = new Map<string, string>();
	return {
		getItem: (k: string) => m.get(k) ?? null,
		setItem: (k: string, v: string) => void m.set(k, v)
	};
};

describe('sampling', () => {
	it('takes about one session in four', () => {
		let seed = 1;
		const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
		let yes = 0;
		for (let i = 0; i < 4000; i++) if (inSample(memory(), rand)) yes++;
		expect(yes / 4000).toBeGreaterThan(SAMPLE_RATE - 0.03);
		expect(yes / 4000).toBeLessThan(SAMPLE_RATE + 0.03);
	});

	it('keeps the choice for the whole session', () => {
		const store = memory();
		expect(inSample(store, () => 0.1)).toBe(true);
		expect(inSample(store, () => 0.9)).toBe(true);
		const out = memory();
		expect(inSample(out, () => 0.9)).toBe(false);
		expect(inSample(out, () => 0.1)).toBe(false);
	});

	it('still decides when storage is blocked', () => {
		const blocked = {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		};
		expect(inSample(blocked, () => 0)).toBe(true);
		expect(inSample(null, () => 0.99)).toBe(false);
	});
});

describe('device and connection', () => {
	it('calls a narrow window or a touch screen under laptop width a phone', () => {
		expect(deviceClass(true, 390)).toBe('phone');
		expect(deviceClass(false, 600)).toBe('phone');
		expect(deviceClass(true, 820)).toBe('phone');
		expect(deviceClass(true, 1366)).toBe('desktop');
		expect(deviceClass(false, 1280)).toBe('desktop');
	});

	it('reads the connection when the browser says', () => {
		expect(netOf({ effectiveType: '4g' })).toBe('4g');
		expect(netOf({ effectiveType: 'slow-2g' })).toBe('2g');
		expect(netOf(undefined)).toBe('unknown');
	});
});

describe('the queue', () => {
	it('keeps only signed-in route patterns and real times, up to one batch', () => {
		const q = new SpeedQueue();
		expect(q.add('/(public)/av', 'tap', 200)).toBe(false);
		expect(q.add(null, 'tap', 200)).toBe(false);
		expect(q.add('/(team)/my', 'tap', 0)).toBe(false);
		expect(q.add('/(team)/my', 'tap', 212.6)).toBe(true);
		expect(q.samples).toEqual([{ r: '/(team)/my', m: 'tap', v: 213 }]);
		for (let i = 0; i < SPEED_MAX_BATCH + 5; i++) q.add('/(team)/my', 'inp', 40);
		expect(q.full).toBe(true);
		expect(q.take()).toHaveLength(SPEED_MAX_BATCH);
		expect(q.samples).toHaveLength(0);
	});
});
