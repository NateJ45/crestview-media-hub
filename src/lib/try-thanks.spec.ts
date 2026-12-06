import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';
import { load } from '../routes/(public)/try/thanks/+page.js';

const open = (search: string) => {
	try {
		load({ url: new URL(`https://hub.test/try/thanks${search}`) } as Parameters<typeof load>[0]);
		return null;
	} catch (e) {
		return isRedirect(e) ? e.location : 'error';
	}
};

describe('the thank-you page', () => {
	it('goes to the form when nothing was sent', () => {
		expect(open('')).toBe('/try');
		expect(open('?job=nonsense')).toBe('/try');
	});

	it('stays for the address the form sends people to', () => {
		expect(open('?job=any')).toBeNull();
		expect(open('?job=sound%2Ccam&sunday=2026-12-13')).toBeNull();
	});
});
