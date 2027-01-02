// Who may read a date's leader part at its own address, /my/schedule/<date>/lead (what Many weeks,
// Services and "Needs you" ask when a leader presses an open job): signed out, somebody on no team,
// a volunteer, and a leader of each team, over the real migrations (node:sqlite). Placeholder names.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import fixture from '../../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import type { LeadPart } from '#lib/service-lead.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { memoryD1 } from '../d1-sqlite.testutil';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';

const SUNDAY = '2026-12-06';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { GET } = await import('../../../routes/(team)/my/schedule/[date]/lead/+server.js');

const signedIn = (roles: AnyRole[], onRota = true): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat' },
	rota: 'Pat',
	role: onRota ? 'volunteer' : 'guest',
	roles,
	shared: false,
	onRota
});
const signedOut: App.Locals = {
	user: null,
	rota: null,
	role: null,
	roles: [],
	shared: false,
	onRota: false
};
const avLead = signedIn(rolesOf('coordinator'));
const creativeLead = signedIn(rolesOf('volunteer', [], ['creative:member', 'creative:lead']));
const bandLead = signedIn(rolesOf('guest', [], ['worship:member', 'worship:lead']), false);

async function ask(locals: App.Locals, date = SUNDAY) {
	try {
		const r = await GET({
			locals,
			params: { date },
			url: new URL(`https://hub.example/my/schedule/${date}/lead`)
		} as never);
		const part: LeadPart | null = await r.json();
		return { status: r.status, part, cache: r.headers.get('cache-control') };
	} catch (e) {
		if (isRedirect(e)) return { status: e.status, to: e.location };
		if (isHttpError(e)) return { status: e.status };
		throw e;
	}
}
/** The job keys in the answer, without their row: `tradSound`, `photo`. */
const jobs = (part?: LeadPart | null) =>
	Object.keys(part?.seats ?? {}).map((k) => k.slice(k.indexOf('|') + 1));

beforeEach(async () => {
	// The route asks the clock itself: the Monday before.
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-30T15:00:00Z') });
	env.DB = memoryD1();
	await seedRota(env.DB, structuredClone(fixture) as Snapshot);
	// The band's places are on a service date only while the band is scheduled in the hub.
	await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
});
afterEach(() => {
	vi.useRealTimers();
});

describe('/my/schedule/<date>/lead', () => {
	it('sends a signed-out visit to sign in before anything is read', async () => {
		env.DB = null as never;
		const r = await ask(signedOut);
		expect(r.status).toBe(303);
		expect(r.to).toMatch(/^\/sign-in/);
	});

	it('is closed to somebody signed in who is on no team', async () => {
		env.DB = null as never;
		expect(await ask(signedIn(rolesOf('guest'), false))).toEqual({ status: 403 });
	});

	it('hands a volunteer who leads nothing an empty answer: no places, no names', async () => {
		const r = await ask(signedIn(rolesOf('volunteer')));
		expect(r.part).toBeNull();
	});

	it('gives a leader of a team on that date their places, and lets nobody keep a copy', async () => {
		const r = await ask(avLead);
		expect(r.status).toBe(200);
		expect(r.part?.teams).toEqual(['av']);
		expect(jobs(r.part)).toContain('tradSound');
		expect(r.cache).toBe('private, no-store');
	});

	it('gives a leader of another team their own places and nothing of the first', async () => {
		const av = new Set(jobs((await ask(avLead)).part));
		const creative = await ask(creativeLead);
		expect(creative.part?.teams).toEqual(['creative']);
		expect(jobs(creative.part).sort()).toEqual(['photo', 'video']);
		const band = await ask(bandLead);
		expect(band.part?.teams).toEqual(['band']);
		for (const r of [creative, band]) expect(jobs(r.part).filter((j) => av.has(j))).toEqual([]);
	});

	it('is empty for a day that is over, and closed to a leader looking at their child\u2019s hub', async () => {
		expect((await ask(avLead, '2026-11-29')).part).toBeNull();
		const acting = signedIn([...rolesOf('coordinator'), 'acting' as AnyRole]);
		expect(await ask(acting)).toEqual({ status: 403 });
	});

	it('knows no page for something that is not a date', async () => {
		expect(await ask(avLead, 'next-sunday')).toEqual({ status: 404 });
	});
});
