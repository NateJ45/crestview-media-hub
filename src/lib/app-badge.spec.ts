import { describe, expect, it } from 'vitest';
import { applyBadge, badgeFor } from './app-badge';

describe('badgeFor', () => {
	it('follows the bell in the signed-in areas', () => {
		expect(badgeFor({ rail: { forYou: 3 }, hubHome: '/my' })).toBe(3);
		expect(badgeFor({ rail: { forYou: 0 }, hubHome: '/my' })).toBe(0);
		expect(badgeFor({ rail: {}, hubHome: '/my' })).toBe(0);
	});
	it('clears when nobody is signed in, and leaves it on a public page while signed in', () => {
		expect(badgeFor({ hubHome: null })).toBe('clear');
		expect(badgeFor({ hubHome: '/my' })).toBeNull();
		expect(badgeFor({})).toBeNull();
	});
});

describe('applyBadge', () => {
	const fake = () => {
		const calls: string[] = [];
		return {
			calls,
			nav: {
				setAppBadge: async (n?: number) => void calls.push(`set ${n}`),
				clearAppBadge: async () => void calls.push('clear')
			}
		};
	};
	it('sets a number and clears at zero', async () => {
		const f = fake();
		await applyBadge(f.nav, 4);
		await applyBadge(f.nav, 0);
		await applyBadge(f.nav, 'clear');
		expect(f.calls).toEqual(['set 4', 'clear', 'clear']);
	});
	it('never throws where badges are missing or refused', async () => {
		await expect(applyBadge({}, 2)).resolves.toBeUndefined();
		const refuses = { setAppBadge: () => Promise.reject(new Error('NotAllowed')) };
		await expect(applyBadge(refuses, 2)).resolves.toBeUndefined();
	});
});
