import { isRedirect } from '@sveltejs/kit';
import { describe, expect, it } from 'vitest';

// The route reads `env` from cloudflare:workers; no database, so it answers with the code's words.
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env: {}
};
const { load } = await import('../routes/(public)/try/thanks/+page.server.js');

const open = async (search: string) => {
	try {
		return await load({ url: new URL(`https://hub.test/try/thanks${search}`) } as Parameters<
			typeof load
		>[0]);
	} catch (e) {
		if (isRedirect(e)) return e.location;
		throw e;
	}
};

describe('the thank-you page', () => {
	it('goes to the form when nothing was sent', async () => {
		expect(await open('')).toBe('/try');
		expect(await open('?job=nonsense')).toBe('/try');
	});

	it("stays for the address the form sends people to, with the form's own words", async () => {
		for (const search of ['?job=any', '?job=sound%2Ccam&sunday=2026-12-13'])
			expect(await open(search)).toMatchObject({
				meta: { blocks: [{ type: 'tryForm', variant: 'closing' }] }
			});
	});
});
