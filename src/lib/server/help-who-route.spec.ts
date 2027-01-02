// Who may ask who a help card can name (GET /my/help/who). What it answers is in help-people.spec.ts.
// Placeholder names only.
import { expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env = { DB: memoryD1(), BETTER_AUTH_SECRET: 'salt', PUBLIC_ORIGIN: 'https://hub.example' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { GET } = await import('../../routes/(team)/my/help/who/+server.js');

const url = new URL('https://hub.example/my/help/who');
async function ask(roles: AnyRole[] | null): Promise<Response | number | string> {
	const locals = roles
		? { user: { id: 'u', email: 'sam@example.org' }, rota: 'Sam', role: 'volunteer', roles }
		: { user: null, rota: null, role: null, roles: [] };
	try {
		return (await GET({ locals, url } as never)) as Response;
	} catch (e) {
		if (isRedirect(e)) return e.location;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

it('sends somebody signed out to sign in, and answers the AV team and no other', async () => {
	await seedRota(env.DB);
	expect(await ask(null)).toMatch(/^\/sign-in/);
	for (const team of ['creative:member', 'worship:lead'] as AnyRole[])
		expect(await ask(rolesOf('volunteer', [], [team])), team).toBe(403);
	const answer = (await ask(rolesOf('volunteer', [], ['av:member']))) as Response;
	expect(answer.status).toBe(200);
	// A number may be in it, so it is kept nowhere.
	expect(answer.headers.get('cache-control')).toBe('private, no-store');
	expect(await answer.json()).toHaveProperty('by');
});
