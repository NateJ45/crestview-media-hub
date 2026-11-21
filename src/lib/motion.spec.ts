import { describe, expect, it } from 'vitest';
import { navDirection, prefersReducedMotion, vtName } from './motion.js';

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

describe('prefersReducedMotion', () => {
	it('is false where matchMedia does not exist (server)', () => {
		expect(prefersReducedMotion()).toBe(false);
	});
});
