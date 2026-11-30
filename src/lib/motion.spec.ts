import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DUR, EASE_OUT, navDirection, navKind, prefersReducedMotion, vtName } from './motion.js';

describe('vtName', () => {
	it('makes a safe, unique-per-id name', () => {
		expect(vtName('sunday', '2026-11-29')).toBe('sunday-2026-11-29');
		expect(vtName('Job Card', 'Pro Presenter!')).toBe('job-card-pro-presenter');
	});
	it('never starts with a digit', () => {
		expect(vtName(42, 'x')).toBe('n42-x');
	});
});

describe('navDirection', () => {
	it('goes back only on a backwards history step', () => {
		expect(navDirection('popstate', -1)).toBe('back');
		expect(navDirection('popstate', 1)).toBe('forward');
		expect(navDirection('link', undefined)).toBe('forward');
	});
});

describe('navKind', () => {
	it('slides between pages and cross-fades a view tab on the same page', () => {
		expect(navKind('/my', '/my/news', 'link', undefined, false)).toBe('forward');
		expect(navKind('/my/news', '/my', 'popstate', -1, false)).toBe('back');
		expect(navKind('/my/shoots', '/my/shoots', 'link', undefined, true)).toBe('tab');
	});
	it('leaves other same-page changes alone (filters, form re-renders)', () => {
		expect(navKind('/admin/people', '/admin/people', 'goto', undefined, false)).toBeNull();
	});
});

describe('motion tokens', () => {
	const css = readFileSync('src/app.css', 'utf8');
	it('matches the script durations to app.css', () => {
		const token = (name: string) => Number(new RegExp(`${name}: (\\d+)ms`).exec(css)?.[1]);
		expect(token('--dur-1')).toBe(DUR.press);
		expect(token('--dur-swap')).toBe(DUR.swap);
		expect(token('--dur-move')).toBe(DUR.move);
		expect(token('--dur-3')).toBe(DUR.sheet);
		expect(token('--dur-count')).toBe(DUR.count);
		expect(css).toContain(`--ease-out: ${EASE_OUT}`);
	});
});

describe('prefersReducedMotion', () => {
	it('is false where matchMedia does not exist (server)', () => {
		expect(prefersReducedMotion()).toBe(false);
	});
});
