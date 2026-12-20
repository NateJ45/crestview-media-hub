// The handlers behind home's note and invitations, over the real migrations (node:sqlite) and the
// fixture rota (placeholder names): POST /my/home/invite (404 while teamFocus is off, 403 for a
// youth person, 400 for a bad key, the person from personKey and never the body), the person
// page's interestHandled (another person's row is refused) and the note and invitation editors
// (refused without news.edit / pages.edit, load and action alike).
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { upsertSnapshot } from './db';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveHubSettings } from './hub-settings';
import { expressInterest, interestsOf, myInterests } from './interests';

// The adapter's `cloudflare:workers` reads its env from this global when a route loads, so set
// it before the routes are imported.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const invite = await import('../../routes/(team)/my/home/invite/+server.js');
const person = await import('../../routes/(admin)/admin/people/[name]/+page.server.js');
const note = await import('../../routes/(admin)/admin/content/note/+page.server.js');
const invites = await import('../../routes/(admin)/admin/content/invites/+page.server.js');

const locals = (rota: string, roles: AnyRole[]): App.Locals => ({
	user: { id: `u-${rota}`, email: `${rota.toLowerCase()}@example.com`, name: rota },
	rota,
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/my');
const json = (body: unknown) =>
	new Request('https://hub.example/my/home/invite', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.append(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url, depends: () => {}, params: {}, ...ev });
const status = async (fn: () => Promise<unknown>) => {
	try {
		const r = (await fn()) as { status?: number } | undefined;
		return r?.status ?? 200;
	} catch (e) {
		return isHttpError(e) ? e.status : 0;
	}
};
const teamFocus = (on: boolean) =>
	saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, teamFocus: on }, 'test', 'Sam');

const volunteer = locals('Morgan', ['volunteer']);

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
});

describe('POST /my/home/invite', () => {
	it('is a 404 while teamFocus is off, and records nothing', async () => {
		const r = await status(() =>
			call(invite.POST, {
				locals: volunteer,
				request: json({ key: 'cam', action: 'interested' })
			})
		);
		expect(r).toBe(404);
		expect(await myInterests(env.DB, 'Morgan')).toEqual([]);
	});

	it('answers a bad key or action with 400', async () => {
		await teamFocus(true);
		for (const body of [
			{ key: 'worship', action: 'interested' },
			{ key: 'nope', action: 'interested' },
			{ action: 'interested' },
			{ key: 'cam', action: 'delete' },
			{ key: 'cam' }
		]) {
			expect(
				await status(() => call(invite.POST, { locals: volunteer, request: json(body) }))
			).toBe(400);
		}
		expect(await myInterests(env.DB, 'Morgan')).toEqual([]);
	});

	it('refuses a youth person with 403 and records nothing', async () => {
		await teamFocus(true);
		const youth = locals('Morgan', ['volunteer', 'youthCreator']);
		const r = await status(() =>
			call(invite.POST, { locals: youth, request: json({ key: 'cam', action: 'interested' }) })
		);
		expect(r).toBe(403);
		expect(await myInterests(env.DB, 'Morgan')).toEqual([]);
	});

	it('takes the person from personKey, never from the body', async () => {
		await teamFocus(true);
		const res = await call(invite.POST, {
			locals: volunteer,
			request: json({
				key: 'cam',
				action: 'interested',
				person: 'Robin',
				by: 'Robin',
				rota: 'Robin'
			})
		});
		expect((await res.json()).ok).toBe(true);
		expect((await myInterests(env.DB, 'Morgan')).map((i) => i.key)).toEqual(['cam']);
		expect(await myInterests(env.DB, 'Robin')).toEqual([]);
		// A guest is keyed by their sign-in id, not by the name they typed.
		const guest: App.Locals = { ...volunteer, role: 'guest', rota: 'Robin' };
		await call(invite.POST, {
			locals: guest,
			request: json({ key: 'video', action: 'interested' })
		}).catch(() => {});
		expect(await myInterests(env.DB, 'Robin')).toEqual([]);
	});

	it('takes it back and puts it away, for the viewer only', async () => {
		await teamFocus(true);
		await call(invite.POST, {
			locals: volunteer,
			request: json({ key: 'cam', action: 'interested' })
		});
		const back = await call(invite.POST, {
			locals: volunteer,
			request: json({ key: 'cam', action: 'withdraw' })
		});
		expect((await back.json()).withdrawn).toBe(true);
		expect(await myInterests(env.DB, 'Morgan')).toEqual([]);
		const away = await call(invite.POST, {
			locals: volunteer,
			request: json({ key: 'pp', action: 'notnow' })
		});
		expect((await away.json()).ok).toBe(true);
	});
});

describe('interestHandled on the person page', () => {
	it("refuses another person's row and marks their own", async () => {
		await expressInterest(env.DB, 'Morgan', 'cam');
		await expressInterest(env.DB, 'Robin', 'photo');
		const [theirs] = await interestsOf(env.DB, 'Robin');
		const [mine] = await interestsOf(env.DB, 'Morgan');
		const coordinator = locals('Sam', ['volunteer', 'coordinator']);
		const refused = await call(person.actions.interestHandled, {
			locals: coordinator,
			params: { name: 'Morgan' },
			request: form({ id: String(theirs.id) })
		});
		expect(refused.status).toBe(404);
		expect((await interestsOf(env.DB, 'Robin'))[0].handledAt).toBeFalsy();
		const ok = await call(person.actions.interestHandled, {
			locals: coordinator,
			params: { name: 'Morgan' },
			request: form({ id: String(mine.id) })
		});
		expect(ok.ok).toBe(true);
	});

	it('needs rota.read', async () => {
		await expressInterest(env.DB, 'Morgan', 'cam');
		const [mine] = await interestsOf(env.DB, 'Morgan');
		expect(
			await status(() =>
				call(person.actions.interestHandled, {
					locals: volunteer,
					params: { name: 'Morgan' },
					request: form({ id: String(mine.id) })
				})
			)
		).toBe(403);
	});
});

describe('the note and invitation editors', () => {
	it('refuse a volunteer without news.edit, load and action alike', async () => {
		expect(await status(() => call(note.load, { locals: volunteer }))).toBe(403);
		for (const fn of [note.actions.save, note.actions.takedown]) {
			expect(
				await status(() =>
					call(fn, { locals: volunteer, request: form({ title: 'T', body: 'B', note: 'n' }) })
				)
			).toBe(403);
		}
	});

	it('refuse a volunteer without pages.edit, load and action alike', async () => {
		expect(await status(() => call(invites.load, { locals: volunteer }))).toBe(403);
		expect(
			await status(() =>
				call(invites.actions.save, {
					locals: volunteer,
					request: form({ key: 'social', open: 'x', note: 'n' })
				})
			)
		).toBe(403);
	});

	it('forward a leader to Website and words: no page shows these words now', async () => {
		const sam = locals('Sam', ['volunteer', 'coordinator']);
		for (const load of [note.load, invites.load])
			await expect((async () => call(load, { locals: sam }))()).rejects.toMatchObject({
				status: 308,
				location: '/admin/content'
			});
	});
});
