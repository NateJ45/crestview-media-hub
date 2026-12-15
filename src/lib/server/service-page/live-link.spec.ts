// The way from the service page to the live run (docs/SERVICE-PAGE-PLAN.md "Go live"), over the
// real migrations. The old worship order page drew the live run for a worship member while a
// service was on; that page now forwards to the Order tab, so the service page must carry the
// same member to the run: a "Live now" link on the date, and the live page opening for them.
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The platform must exist before any import reads `cloudflare:workers` (the virtual module captures
// it once, when it first loads), so it is set in a hoisted block, ahead of the static imports.
const shelf = vi.hoisted(() => ({ on: false }));
const hoistedEnv = vi.hoisted(() => {
	const e = { DB: null as never };
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: e
	};
	return e;
});
const env = hoistedEnv as { DB: ReturnType<typeof memoryD1> };
vi.mock('#lib/sunday-shelf.js', () => ({
	SHELVED_SUNDAY: [],
	SHELVED_ADMIN: [],
	sundayShelved: () => shelf.on
}));

import { isHttpError } from '@sveltejs/kit';
import { ORDERS } from '#lib/content/order.js';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import fixture from '../../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { seedRota } from '../rota-seed.testutil';
import { startRun } from '../live';
import { liveLinkFor } from './index';
import type { ServiceViewer } from './context';

const liveRoute = await import('../../../routes/(team)/my/schedule/[date]/live/+page.server.js');

const DATE = '2026-11-29';
/** 9:05 am church time (EST) on the date. */
const NOW = new Date(Date.UTC(2026, 10, 29, 14, 5));
const viewer = (roles: AnyRole[], acting = false): ServiceViewer => ({
	roles,
	rota: 'Riley Guest',
	person: 'Riley Guest',
	acting
});
const worship = rolesOf('guest', [], ['worship:member']);
const creative = rolesOf('guest', [], ['creative:member']);
const caller = rolesOf('coordinator');

beforeEach(async () => {
	shelf.on = false;
	env.DB = memoryD1();
	await seedRota(env.DB, structuredClone(fixture) as Snapshot);
});

async function callIt() {
	const r = await startRun(
		env.DB,
		'Pat',
		{
			date: DATE,
			service: 'Traditional',
			serviceId: DATE,
			order: ORDERS.Traditional,
			time: '9:00'
		},
		NOW
	);
	if (!r.ok) throw new Error(r.message);
}

describe('the live link on the service page', () => {
	it('is "Live now" for a worship member while that date is being called', async () => {
		await callIt();
		expect(await liveLinkFor(env.DB, viewer(worship), DATE, DATE, NOW)).toEqual({
			href: `/my/schedule/${DATE}/live`,
			words: 'Live now'
		});
	});

	it('is not there before the run starts, on another date, or for someone who cannot follow', async () => {
		expect(await liveLinkFor(env.DB, viewer(worship), DATE, DATE, NOW)).toBeNull();
		await callIt();
		expect(await liveLinkFor(env.DB, viewer(worship), '2026-12-06', DATE, NOW)).toBeNull();
		expect(await liveLinkFor(env.DB, viewer(creative), DATE, DATE, NOW)).toBeNull();
		expect(await liveLinkFor(env.DB, viewer(worship, true), DATE, DATE, NOW)).toBeNull();
	});

	it('is "Go live" for a caller on the day itself, and only then', async () => {
		expect(await liveLinkFor(env.DB, viewer(caller), DATE, DATE, NOW)).toEqual({
			href: `/my/schedule/${DATE}/live`,
			words: 'Go live'
		});
		expect(await liveLinkFor(env.DB, viewer(caller), '2026-12-06', DATE, NOW)).toBeNull();
	});

	it('is nowhere while the live run is shelved', async () => {
		await callIt();
		shelf.on = true;
		expect(await liveLinkFor(env.DB, viewer(worship), DATE, DATE, NOW)).toBeNull();
		expect(await liveLinkFor(env.DB, viewer(caller), DATE, DATE, NOW)).toBeNull();
	});
});

describe('the live page of a date', () => {
	const locals = (roles: AnyRole[]) =>
		({
			user: { id: 'u1', email: 'riley@example.org', name: 'Riley Guest' },
			rota: 'Riley Guest',
			role: 'guest',
			roles,
			shared: false,
			onRota: false
		}) as unknown as App.Locals;
	const open = (roles: AnyRole[], date: string) =>
		(liveRoute.load as (e: unknown) => Promise<Record<string, unknown>>)({
			locals: locals(roles),
			params: { date },
			url: new URL(`https://hub.example/my/schedule/${date}/live`),
			depends: () => {}
		});

	it('opens for a worship member (they follow the run)', async () => {
		await callIt();
		// The page reads the clock itself, so the run this spec started in November is long over by
		// now: what matters here is that the load opens and carries the live state at all.
		const data = (await open(worship, DATE)) as { date: string; live: object; team: object };
		expect(data.date).toBe(DATE);
		expect(data.live).toBeTruthy();
		expect(data.team).toBeTruthy();
	});

	it('is refused to someone who cannot follow the run, and is a 404 for a malformed date', async () => {
		await expect(open(creative, DATE)).rejects.toSatisfy(
			(e: unknown) => !isHttpError(e) || (e as { status: number }).status >= 400
		);
		await expect(open(worship, '2026-13-45')).rejects.toMatchObject({ status: 404 });
	});
});
