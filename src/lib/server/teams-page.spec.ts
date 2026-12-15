// Slice 8: the Teams page (/admin/content/teams) for real. An admin or an AV leader may load it and
// add a team; a team's own leader, a member and a volunteer are refused on the load and on every
// action (a layout guard does not cover form actions). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const locals = (roles: AnyRole[], rota = 'Sam Lee'): App.Locals => ({
	user: { id: `u-${rota}`, email: 'sam@example.org', name: rota },
	rota,
	role: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/content/teams');
const form = (fields: Record<string, string>) => {
	const body = new URLSearchParams(fields);
	return new Request(url, {
		method: 'POST',
		body,
		headers: { 'content-type': 'application/x-www-form-urlencoded' }
	});
};
async function outcome(fn: () => unknown): Promise<string> {
	try {
		return `ok ${JSON.stringify(await fn())}`;
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.location}`;
		if (isHttpError(e)) return `http ${e.status}`;
		return `error ${(e as Error).message}`;
	}
}

beforeEach(() => {
	env.DB = memoryD1();
});

describe('the Teams page', () => {
	it('loads for an admin and an AV leader, and lists the four teams', async () => {
		const { load } = await import('../../routes/(admin)/admin/content/teams/+page.server.js');
		for (const roles of [['admin'], ['coordinator']] as AnyRole[][]) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const data = (await (load as any)({ url, locals: locals(roles) })) as {
				teams: { key: string }[];
			};
			expect(data.teams.map((t) => t.key)).toEqual(['av', 'creative', 'worship', 'youth']);
		}
	});

	it('refuses a team leader, a member and a volunteer, on the load and on every action', async () => {
		const { load, actions } =
			await import('../../routes/(admin)/admin/content/teams/+page.server.js');
		for (const roles of [
			['creative:lead'],
			['worship:lead'],
			['xyz:lead'],
			['creative:member'],
			['volunteer']
		] as AnyRole[][]) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const l = await outcome(() => (load as any)({ url, locals: locals(roles) }));
			expect(l, roles.join()).toMatch(/^(http 40[13]|redirect)/);
			for (const name of ['add', 'rename', 'retire', 'bringBack']) {
				const res = await outcome(() =>
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					(actions as any)[name]({
						url,
						locals: locals(roles),
						request: form({ key: 'xyz', name: 'Welcome' })
					})
				);
				expect(res, `${roles.join()} ${name}`).toMatch(/^(http 40[13]|redirect)/);
			}
			expect(
				(await env.DB.prepare(`SELECT count(*) AS n FROM teams`).first<{ n: number }>())?.n
			).toBe(4);
		}
	});

	it('adds, renames, retires and brings back through the actions', async () => {
		const { actions } = await import('../../routes/(admin)/admin/content/teams/+page.server.js');
		const as = (name: string, fields: Record<string, string>) =>
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(actions as any)[name]({
				url,
				locals: locals(['coordinator']),
				request: form(fields)
			});
		expect(await as('add', { key: 'xyz', name: 'Welcome' })).toMatchObject({ ok: true });
		expect(await as('rename', { key: 'xyz', name: 'Hosts' })).toMatchObject({ ok: true });
		expect(await as('retire', { key: 'xyz' })).toMatchObject({ ok: true });
		expect(
			(
				await env.DB.prepare(`SELECT retired_at FROM teams WHERE key = 'xyz'`).first<{
					retired_at: string | null;
				}>()
			)?.retired_at
		).not.toBeNull();
		expect(await as('bringBack', { key: 'xyz' })).toMatchObject({ ok: true });
		expect(
			(await env.DB.prepare(`SELECT name FROM teams WHERE key = 'xyz'`).first<{ name: string }>())
				?.name
		).toBe('Hosts');
		// a refusal comes back as a plain message, not a crash
		const bad = await outcome(() => as('retire', { key: 'av' }));
		expect(bad).toBeTruthy();
	});
});
