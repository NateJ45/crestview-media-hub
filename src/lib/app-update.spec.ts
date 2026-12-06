import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { updateStep } from './app-update.js';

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

describe('UpdateNotice keeps to those rules', () => {
	const view = readFileSync('src/lib/components/pwa/UpdateNotice.svelte', 'utf8');
	it('asks updateStep before every reload it starts by itself', () => {
		expect(view).toContain("if (step() === 'now') {");
		expect(view).toContain("if (step() === 'wait') return;");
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
