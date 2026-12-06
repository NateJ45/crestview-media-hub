// "I have a problem" (/live/me, action 'flag'): only someone with a job on the service being
// called, or a leader who calls it, raises a flag. Placeholder names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORDERS } from '#lib/content/order.js';

// Calling a service is shelved (src/lib/sunday-shelf.ts). The feature keeps its tests: these
// run with the shelf lifted, and sunday-shelf.spec.ts covers what the shelf hides.
vi.mock('#lib/sunday-shelf.js', () => ({
	SHELVED_SUNDAY: [],
	SHELVED_ADMIN: [],
	sundayShelved: () => false
}));

import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import fixture from '../../../fixtures/snapshot.json';
import { memoryD1 } from './d1-sqlite.testutil.js';
import { upsertSnapshot } from './db.js';
import { openFlags, startRun } from './live.js';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/live/me/+server.js');

const DATE = '2026-11-29';
let runId = '';

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	// 9:05 am church time on a Sunday the fixture has a Traditional service.
	vi.setSystemTime(new Date(Date.UTC(2026, 10, 29, 14, 5)));
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as unknown as Snapshot);
	const r = await startRun(env.DB, 'Pat', {
		date: DATE,
		service: 'Traditional',
		serviceId: DATE,
		order: ORDERS.Traditional,
		time: '9:00'
	});
	if (!r.ok) throw new Error(r.message);
	runId = r.run.id;
});
afterEach(() => vi.useRealTimers());

const flag = async (rota: string, roles: AnyRole[]) => {
	const res = await route.POST({
		locals: {
			user: { id: 'u1', email: `${rota.toLowerCase()}@example.com`, name: rota },
			rota,
			role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
			roles,
			shared: false,
			onRota: true
		},
		url: new URL('https://hub.example/live/me'),
		request: new Request('https://hub.example/live/me', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ action: 'flag' })
		})
	} as never);
	return (await res.json()) as { ok: boolean };
};

describe('"I have a problem" during a live service', () => {
	it('refuses someone with no job on the service and raises nothing', async () => {
		expect((await flag('Morgan', ['volunteer'])).ok).toBe(false);
		expect(await openFlags(env.DB, runId)).toEqual([]);
	});

	it('takes a flag from someone on the service, and from a leader calling it', async () => {
		expect((await flag('Jordan', ['volunteer'])).ok).toBe(true);
		expect((await flag('Pat', ['volunteer', 'coordinator'])).ok).toBe(true);
		expect((await openFlags(env.DB, runId)).map((f) => f.person).sort()).toEqual(['Jordan', 'Pat']);
	});
});
