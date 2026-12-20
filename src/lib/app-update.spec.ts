import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TAKE_OVER_MS, takeOver, updateStep } from './app-update.js';

describe('when the app takes a new build by itself', () => {
	it('reloads at once for someone who has just opened it and touched nothing', () => {
		expect(updateStep({ online: true, untouched: true, busy: false })).toBe('now');
	});
	it('waits for the next press on a link once they have touched the page', () => {
		expect(updateStep({ online: true, untouched: false, busy: false })).toBe('next');
	});
	it('never reloads over typed words, a dialog or an exam', () => {
		expect(updateStep({ online: true, untouched: true, busy: true })).toBe('next');
	});
	it('does nothing by itself offline: a reload would land on the offline page', () => {
		expect(updateStep({ online: false, untouched: true, busy: false })).toBe('wait');
		expect(updateStep({ online: false, untouched: false, busy: true })).toBe('wait');
	});
});

describe('Reload never just spins', () => {
	beforeEach(() => void vi.useFakeTimers());
	afterEach(() => void vi.useRealTimers());
	const worker = (state: ServiceWorkerState = 'installed', postMessage = vi.fn()) => ({
		state,
		postMessage
	});
	it('loads the page anyway when the new worker never answers', () => {
		const go = vi.fn();
		const w = worker();
		takeOver(w, go);
		expect(w.postMessage).toHaveBeenCalledWith({ type: 'skip-waiting' });
		vi.advanceTimersByTime(TAKE_OVER_MS - 1);
		expect(go).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(go).toHaveBeenCalledTimes(1);
	});
	it('goes as soon as the worker has taken over, and only once', () => {
		const go = vi.fn();
		const leave = takeOver(worker(), go);
		leave();
		vi.advanceTimersByTime(TAKE_OVER_MS * 2);
		expect(go).toHaveBeenCalledTimes(1);
	});
	it('goes at once when there is nothing left to wait for', () => {
		const broken = vi.fn(() => {
			throw new Error('gone');
		});
		for (const w of [null, worker('activated'), worker('redundant'), worker('installed', broken)]) {
			const go = vi.fn();
			takeOver(w, go);
			expect(go).toHaveBeenCalledTimes(1);
		}
	});
});

describe('UpdateNotice keeps to those rules', () => {
	const view = readFileSync('src/lib/components/pwa/UpdateNotice.svelte', 'utf8');
	it('asks updateStep before every reload it starts by itself', () => {
		expect(view).toContain("if (step() === 'now') {");
		expect(view).toContain("if (step() === 'wait') return;");
	});
	it('starts every reload through takeOver, the Reload button too', () => {
		expect(view).toContain('leave = takeOver(waiting, go);');
		expect(view).toContain('onclick={reload}');
		expect(view).not.toContain("postMessage({ type: 'skip-waiting' });\n\t}");
	});
	it('holds only a link or a goto, never a form post, Back or an in-page jump', () => {
		expect(view).toContain("if (nav.type !== 'link' && nav.type !== 'goto') return;");
		expect(view).toContain('to.pathname === location.pathname');
	});
	it('the service worker still never takes over without being asked', () => {
		const sw = readFileSync('src/service-worker/index.ts', 'utf8');
		expect(sw.match(/skipWaiting\(\)/g)).toHaveLength(1);
		expect(sw).toContain("if (event.data?.type === 'skip-waiting') void self.skipWaiting();");
	});
});
