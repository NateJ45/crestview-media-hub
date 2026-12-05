// My jobs (/my/learn/paths): the tick and the training form act only for the person signed in,
// keyed like every other "my own" row (personKey). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { progressFor } from './training-paths';

const env: { DB: ReturnType<typeof memoryD1>; FORMS_IN_APP?: string } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const page = await import('../../routes/(team)/my/learn/paths/+page.server.js');

beforeEach(() => {
	env.DB = memoryD1();
	env.FORMS_IN_APP = 'on';
});

// Someone in only by a grant (church staff) whose typed name happens to be a volunteer's.
const guest = (): App.Locals => ({
	user: { id: 'u9', email: 'someone@example.org', name: 'Sam' },
	rota: 'Sam',
	role: 'guest',
	roles: ['guest', 'viewer'] as AnyRole[],
	shared: false,
	onRota: false
});
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/my/learn/paths', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, locals: App.Locals, request: Request) =>
	fn({ locals, request, url: new URL('https://hub.example/my/learn/paths') });

describe('My jobs never acts as a volunteer who shares a guest’s name', () => {
	it('keys a guest’s tick by their sign-in, never the volunteer’s rota name', async () => {
		const r = await call(
			page.actions.tick,
			guest(),
			form({ job: 'sound', step: 'start-guide', done: '1' })
		);
		expect(r).toMatchObject({ ok: true });
		expect(await progressFor(env.DB, 'Sam')).toEqual([]);
		expect((await progressFor(env.DB, 'guest:u9')).map((m) => m.stepId)).toEqual(['start-guide']);
	});

	it('refuses the training form for someone off the rota, sending nothing', async () => {
		const r = await call(page.actions.training, guest(), form({ sound: 'Trained' }));
		expect(r.status).toBe(403);
	});
});
