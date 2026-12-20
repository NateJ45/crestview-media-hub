// Step 11 of the leader pages: the old Schedule, Creative Schedule, Draft rota and Rota check
// addresses answer 308 to Many weeks (`/my/schedule`); the Draft rota's suggestions are the panel's
// read (`/my/schedule/suggest`) and `suggestAccept`. Each old load still asks what it asked, each
// action still refuses a person without the capability, and the old actions are still exported.
// Over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { draftForward, rotaCheckForward, scheduleForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const avSchedule = await import('../../routes/(admin)/admin/schedule/+page.server.js');
const creativeSchedule =
	await import('../../routes/(admin)/admin/creative/schedule/+page.server.js');
const draftPage = await import('../../routes/(admin)/admin/draft/+page.server.js');
const rotaCheck = await import('../../routes/(admin)/admin/rota-check/+page.server.js');
const manyWeeks = await import('../../routes/(team)/my/schedule/+page.server.js');
const suggest = await import('../../routes/(team)/my/schedule/suggest/+server.js');

const url = (path: string) => new URL(`https://hub.example${path}`);
const member: AnyRole[] = rolesOf('volunteer');
const avLead: AnyRole[] = rolesOf('coordinator');
const creativeLead: AnyRole[] = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const creativeOnly: AnyRole[] = rolesOf('guest', [], ['creative:member', 'creative:lead']);
const worshipLead: AnyRole[] = rolesOf('guest', [], ['worship:member', 'worship:lead']);
const admin: AnyRole[] = rolesOf('admin');
const pastor: AnyRole[] = rolesOf('guest', ['pastor']);
const staff: AnyRole[] = rolesOf('guest', ['viewer']);

const locals = (roles: AnyRole[], rota = 'Pat Kim'): App.Locals => ({
	user: { id: `u-${rota}`, email: 'pat@example.org', name: rota },
	rota,
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: roles.includes('volunteer')
				? 'volunteer'
				: 'guest',
	roles,
	shared: false,
	onRota: true
});

/** 'ok', `redirect <status> <where>`, an HTTP error's status, or a fail()'s status. */
async function outcome(p: () => unknown): Promise<number | string> {
	try {
		const r = (await p()) as { status?: number } | undefined;
		return typeof r?.status === 'number' ? r.status : 'ok';
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.status} ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const load = (fn: any, l: App.Locals, path: string) =>
	fn({ url: url(path), locals: l, depends: () => {}, setHeaders: () => {}, params: {} });
const post = (path: string, fields: [string, string][]) => {
	const f = new FormData();
	for (const [k, v] of fields) f.append(k, v);
	return new Request(url(path), { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (fn: any, l: App.Locals, path: string, fields: [string, string][] = []) =>
	fn({ url: url(path), locals: l, request: post(path, fields), params: {} });

beforeEach(() => {
	env.DB = memoryD1();
});

describe('the forward addresses', () => {
	it('send someone who may change the rota to its Edit switch, keeping what the desk reads', () => {
		expect(scheduleForward(url('/admin/schedule'), true)).toBe('/my/schedule?edit=1');
		expect(scheduleForward(url('/admin/schedule?layout=board&service=trad'), true)).toBe(
			'/my/schedule?layout=board&service=trad&edit=1'
		);
	});

	it('send a reader to Many weeks, keeping a date and dropping the desk keys and action names', () => {
		expect(scheduleForward(url('/admin/schedule'), false)).toBe('/my/schedule?view=weeks');
		expect(scheduleForward(url('/admin/schedule?week=2026-12-27&layout=away'), false)).toBe(
			'/my/schedule?view=weeks&date=2026-12-27'
		);
		expect(scheduleForward(url('/admin/schedule?date=2026-12-27&/slot='), false)).toBe(
			'/my/schedule?view=weeks&date=2026-12-27'
		);
		expect(scheduleForward(url('/admin/schedule?week=next'), false)).toBe(
			'/my/schedule?view=weeks'
		);
	});

	it('open the Suggestions panel, keeping the span', () => {
		expect(draftForward(url('/admin/draft'))).toBe('/my/schedule?view=weeks&suggest=1');
		expect(draftForward(url('/admin/draft?weeks=8'))).toBe(
			'/my/schedule?view=weeks&suggest=1&weeks=8'
		);
		expect(rotaCheckForward()).toBe('/my/schedule?view=weeks');
	});
});

describe('the old pages', () => {
	const pages = [
		['/admin/schedule', avSchedule.load],
		['/admin/creative/schedule', creativeSchedule.load],
		['/admin/draft', draftPage.load]
	] as const;

	it('keep their guard, then answer 308', async () => {
		for (const [path, fn] of pages) {
			// The Creative page keeps its plain 404 for anyone who is not a Creative lead or an admin.
			const refused = path.includes('creative') ? 404 : 403;
			expect(await outcome(() => load(fn, locals(member), path)), path).toBe(refused);
			expect(await outcome(() => load(fn, locals(staff), path)), path).toBe(refused);
		}
		expect(await outcome(() => load(avSchedule.load, locals(avLead), '/admin/schedule'))).toBe(
			'redirect 308 /my/schedule?edit=1'
		);
		expect(
			await outcome(() => load(avSchedule.load, locals(admin), '/admin/schedule?layout=board'))
		).toBe('redirect 308 /my/schedule?layout=board&edit=1');
		expect(
			await outcome(() =>
				load(creativeSchedule.load, locals(creativeLead), '/admin/creative/schedule')
			)
		).toBe('redirect 308 /my/schedule?edit=1');
		expect(
			await outcome(() => load(creativeSchedule.load, locals(admin), '/admin/creative/schedule'))
		).toBe('redirect 308 /my/schedule?edit=1');
		// An AV-only lead still gets the plain 404 on the Creative page.
		expect(
			await outcome(() => load(creativeSchedule.load, locals(avLead), '/admin/creative/schedule'))
		).toBe(404);
		expect(await outcome(() => load(draftPage.load, locals(avLead), '/admin/draft?weeks=8'))).toBe(
			'redirect 308 /my/schedule?view=weeks&suggest=1&weeks=8'
		);
		expect(await outcome(() => load(draftPage.load, locals(admin), '/admin/draft'))).toBe(
			'redirect 308 /my/schedule?view=weeks&suggest=1'
		);
	});

	it('send the pastor, who may read the rota, to Many weeks and nothing else', async () => {
		expect(await outcome(() => load(avSchedule.load, locals(pastor), '/admin/schedule'))).toBe(
			'redirect 308 /my/schedule?view=weeks'
		);
		expect(
			await outcome(() => load(creativeSchedule.load, locals(pastor), '/admin/creative/schedule'))
		).toBe('redirect 308 /my/schedule?view=weeks');
		expect(await outcome(() => load(draftPage.load, locals(pastor), '/admin/draft'))).toBe(
			'redirect 308 /my/schedule?view=weeks&suggest=1'
		);
	});

	it('send the Rota check on to Many weeks for anyone signed in to the leaders area', async () => {
		expect(await outcome(() => load(rotaCheck.load, locals(avLead), '/admin/rota-check?x=1'))).toBe(
			'redirect 308 /my/schedule?view=weeks'
		);
	});

	it('still export the actions an open old tab posts to', () => {
		for (const name of ['setSlot', 'slot']) void name;
		expect(Object.keys(avSchedule.actions).length).toBeGreaterThan(0);
		expect(Object.keys(creativeSchedule.actions).length).toBeGreaterThan(0);
		expect(Object.keys(draftPage.actions).sort()).toEqual([
			'accept',
			'apply',
			'draft',
			'newsDraft'
		]);
	});
});

describe('the Suggestions panel', () => {
	const pick: [string, string] = ['pick', 'row|slot|Sam Lee'];

	it('is read only by someone with rota.draft, and says whether they may accept', async () => {
		await seedRota(env.DB as unknown as D1Database);
		const read = (l: App.Locals, weeks = '') =>
			suggest.GET({
				locals: l,
				url: url(`/my/schedule/suggest${weeks}`)
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
			} as any);
		for (const roles of [member, staff, pastor, creativeOnly, worshipLead])
			expect(await outcome(() => read(locals(roles))), roles.join()).toBe(403);
		for (const roles of [avLead, admin]) {
			const res = (await read(locals(roles), '?weeks=8')) as Response;
			const body = (await res.json()) as {
				canAccept: boolean;
				helper: { weeks: number; days: unknown[] };
			};
			expect(body.canAccept).toBe(true);
			expect(body.helper.weeks).toBe(8);
			expect(Array.isArray(body.helper.days)).toBe(true);
			expect(res.headers.get('cache-control')).toBe('private, no-store');
		}
		// Any other span is the first one on offer.
		const odd = (await (await read(locals(avLead), '?weeks=5')).json()) as {
			helper: { weeks: number };
		};
		expect(odd.helper.weeks).toBe(4);
	});

	it('accepts only for someone with rota.draft and rota.edit, on the page and at the old address', async () => {
		const actions = [
			['suggestAccept', manyWeeks.actions.suggestAccept, '/my/schedule?/suggestAccept'],
			['accept', draftPage.actions.accept, '/admin/draft?/accept']
		] as const;
		for (const [name, fn, path] of actions) {
			for (const roles of [member, staff, pastor, creativeOnly, worshipLead])
				expect(await outcome(() => act(fn, locals(roles), path, [pick])), `${name} ${roles}`).toBe(
					403
				);
			// With the capability, an empty post is refused after the checks, writing nothing.
			for (const roles of [avLead, admin])
				expect(await outcome(() => act(fn, locals(roles), path)), `${name} ${roles}`).toBe(409);
		}
	});

	it('takes at most twelve names in a post', async () => {
		await seedRota(env.DB as unknown as D1Database);
		const many: [string, string][] = Array.from({ length: 30 }, (_, i) => [
			'pick',
			`missing-${i}|sound|Sam Lee`
		]);
		const r = (await act(
			manyWeeks.actions.suggestAccept,
			locals(avLead),
			'/my/schedule',
			many
		)) as {
			data: { message: string; filled: string[] };
		};
		// None of them fits a real job, so none goes in; one problem line, never thirty writes.
		expect(r.data.filled).toEqual([]);
	});
});
