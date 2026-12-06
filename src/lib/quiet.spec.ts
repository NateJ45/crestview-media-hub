import { describe, expect, it } from 'vitest';
import { quietWait, runWhenQuiet, type QuietDeps } from './quiet.js';

/** A hand-wound clock: timers fire when `tick` passes their time. */
function clock() {
	let now = 100_000;
	let id = 0;
	const timers = new Map<number, { at: number; fn: () => void }>();
	const state = { lastActive: 0, busy: false };
	const deps: QuietDeps = {
		now: () => now,
		setTimeout: (fn, ms) => {
			timers.set(++id, { at: now + ms, fn });
			return id;
		},
		clearTimeout: (t) => void timers.delete(t as number),
		lastActive: () => state.lastActive,
		busy: () => state.busy
	};
	const tick = (ms: number) => {
		const end = now + ms;
		for (;;) {
			const next = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
			if (!next || next[1].at > end) break;
			timers.delete(next[0]);
			now = next[1].at;
			next[1].fn();
		}
		now = end;
	};
	return { deps, state, tick, press: () => (state.lastActive = now) };
}

describe('quietWait', () => {
	it('is zero once the last press is old enough, else what is left', () => {
		expect(quietWait(5000, 1000, 2500)).toBe(0);
		expect(quietWait(2000, 1000, 2500)).toBe(1500);
	});
});

describe('runWhenQuiet: a frame refresh never rides on a press', () => {
	it('always waits the quiet time from the ask, even when nobody has pressed lately', () => {
		const c = clock();
		let ran = 0;
		runWhenQuiet(c.deps, () => ran++, 2500);
		c.tick(2499);
		expect(ran).toBe(0);
		c.tick(1);
		expect(ran).toBe(1);
	});

	it('a press just after the ask (back to the window, then a tap) puts it off', () => {
		const c = clock();
		let ran = 0;
		runWhenQuiet(c.deps, () => ran++, 2000);
		c.tick(300);
		c.press();
		c.tick(1900);
		expect(ran).toBe(0);
		c.tick(100);
		expect(ran).toBe(1);
	});

	it('waits out a press, and a second press moves it on again', () => {
		const c = clock();
		let ran = 0;
		c.press();
		runWhenQuiet(c.deps, () => ran++, 2500);
		c.tick(2000);
		c.press();
		c.tick(2400);
		expect(ran).toBe(0);
		c.tick(200);
		expect(ran).toBe(1);
	});

	it('holds off while a page is on its way', () => {
		const c = clock();
		let ran = 0;
		c.state.busy = true;
		runWhenQuiet(c.deps, () => ran++, 1000);
		c.tick(5000);
		expect(ran).toBe(0);
		c.state.busy = false;
		c.tick(1000);
		expect(ran).toBe(1);
	});

	it('gives up on someone who keeps going, and never runs twice', () => {
		const c = clock();
		let ran = 0;
		runWhenQuiet(c.deps, () => ran++, 2500, 10_000);
		for (let i = 0; i < 20; i++) {
			c.press();
			c.tick(1000);
		}
		c.tick(60_000);
		expect(ran).toBe(0);
	});

	it('can be cancelled', () => {
		const c = clock();
		let ran = 0;
		c.press();
		const cancel = runWhenQuiet(c.deps, () => ran++, 2500);
		cancel();
		c.tick(10_000);
		expect(ran).toBe(0);
	});
});
