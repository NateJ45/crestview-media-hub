// The frame load over the real migrations (docs/PERFORMANCE.md "The frame load, 2026-12-10"): the
// team and leaders' layouts await only what draws the frame and stream the rest, and the streamed
// reads start once the response is built, never before. A layout re-run (a change of workspace)
// stays inside a small budget of D1 round trips; every guard still runs first.
import { describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { instrumentD1, withTiming } from './timing';
import { clearShortCache, deferAfter } from './short-cache';

// instrumentD1 wraps a binding's prototype: give the in-memory database one of its own.
class TestD1 {
	constructor(private base: ReturnType<typeof memoryD1>) {}
	prepare(sql: string) {
		return this.base.prepare(sql);
	}
	batch(list: never) {
		return this.base.batch(list);
	}
}

// The adapter's `cloudflare:workers` reads its env from this global when the module loads.
const env: { DB: D1Database; LINK_SECRET?: string } = { DB: null as never, LINK_SECRET: 'x' };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const team = await import('../../routes/(team)/+layout.server.js');
const admin = await import('../../routes/(admin)/+layout.server.js');

/** Awaited round trips at most, for a leader with everything on (the brief's target was 40). */
const BUDGET = 40;
const STREAMED = ['rail', 'forYou', 'faces', 'newThanks', 'sideCard'];

const person = (roles: AnyRole[]): App.Locals =>
	({
		user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
		rota: 'Sam',
		role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
		roles,
		shared: false,
		onRota: true
	}) as App.Locals;

async function frame(load: unknown, locals: App.Locals, path: string) {
	clearShortCache();
	const event = {
		locals: { ...locals },
		url: new URL('https://hub.example' + path),
		setHeaders: () => {},
		depends: () => {}
	};
	return withTiming(async (t) => {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const done = await deferAfter(async () => (load as any)(event));
		const awaited = t.queries;
		const data = done.value as Record<string, unknown>;
		const before = t.queries;
		await Promise.resolve();
		const startedEarly = t.queries !== before;
		await Promise.all(done.jobs.map((j) => j()));
		const values: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(data)) values[k] = await v;
		return { data, values, awaited, all: t.queries, startedEarly };
	});
}

async function db() {
	env.DB = new TestD1(memoryD1()) as unknown as D1Database;
	instrumentD1(env.DB);
	await seedRota(env.DB);
}

describe('the frame load', () => {
	it('a leader in the team frame: the counts stream, the frame stays inside the budget', async () => {
		await db();
		const r = await frame(team.load, person(['coordinator', 'volunteer'] as AnyRole[]), '/my');
		for (const k of STREAMED) expect(r.data[k], k).toBeInstanceOf(Promise);
		// What draws the frame itself is a value: the navigation, the chip, tours.
		for (const k of ['navGroups', 'railSunday', 'tours', 'chatOn', 'hasCourses'])
			expect(r.data[k] instanceof Promise, k).toBe(false);
		expect(r.startedEarly).toBe(false);
		expect(r.awaited).toBeLessThanOrEqual(BUDGET);
		// The streamed work still happens, after the response, and arrives whole.
		expect(r.all).toBeGreaterThan(r.awaited);
		expect(typeof (r.values.rail as { needs: unknown }).needs).toBe('number');
		expect(r.values.forYou).toBe((r.values.rail as { forYou: number }).forYou);
	});

	it('a leader in the leaders frame: Needs you and the phone bar count stream', async () => {
		await db();
		const r = await frame(admin.load, person(['coordinator', 'volunteer'] as AnyRole[]), '/admin');
		for (const k of ['rail', 'forYou', 'faces', 'navCounts'])
			expect(r.data[k], k).toBeInstanceOf(Promise);
		expect(r.awaited).toBeLessThanOrEqual(BUDGET);
		const rail = r.values.rail as { needs: number };
		expect(r.values.navCounts).toEqual({ today: rail.needs });
	});

	it('a volunteer: no Needs you count, and no faces without the team directory', async () => {
		await db();
		const r = await frame(team.load, person(['volunteer'] as AnyRole[]), '/my');
		expect((r.values.rail as { needs: unknown }).needs).toBeNull();
		expect(r.awaited).toBeLessThanOrEqual(BUDGET);
	});

	it('the guard still runs before anything is read or streamed', async () => {
		await db();
		try {
			await frame(admin.load, person(['volunteer'] as AnyRole[]), '/admin');
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		}
	});
});
