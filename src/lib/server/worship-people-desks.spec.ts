// Band people and the Choir moved onto /my/team/people (step 11): each leader gets exactly the data
// the two old pages gave, nobody else gets a trace of it, every action re-checks its capability under
// both its old and its new name, the old addresses forward with the query kept, and the choir's
// answers on the service page are for the same people and write the same way. Placeholder names.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { bandPeopleForward, choirForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { saveHubSettings } from './hub-settings';
import { setBandMember } from './band-rota';
import { addChoirMember, choirLines, choirPicks } from './choir';

const env: { DB: ReturnType<typeof memoryD1>; BETTER_AUTH_SECRET: string } = {
	DB: null as never,
	BETTER_AUTH_SECRET: 'test-salt-not-real'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { bandPeopleDesk, bandPeopleActions, bandPeopleNewActions } =
	await import('./band-people-route.js');
const { choirDesk, choirActions, choirNewActions } = await import('./choir-route.js');
const { choirPart } = await import('./service-page/choir.js');
const oldBand = await import('../../routes/(admin)/admin/worship/band/people/+page.server.js');
const oldChoir = await import('../../routes/(admin)/admin/worship/band/choir/+page.server.js');
const servicePage = await import('../../routes/(team)/my/schedule/[date]/+page.server.js');

const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const worshipMember = rolesOf('volunteer', [], ['worship:member']);
const admin = rolesOf('admin');
const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const member = rolesOf('volunteer');
const pastor: AnyRole[] = ['guest', 'pastor'];
const staff: AnyRole[] = ['guest', 'viewer'];
const NOT_LEADS: [string, AnyRole[]][] = [
	['a member', member],
	['a worship member', worshipMember],
	['an AV leader', avLead],
	['a Creative leader', creativeLead],
	['a pastor', pastor],
	['church staff', staff]
];

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat Kim' },
	rota: 'Pat Kim',
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: roles.includes('volunteer')
});
const url = (path: string) => new URL(`https://hub.example${path}`);
const post = (
	fn: unknown,
	roles: AnyRole[],
	o: Record<string, string> = {},
	path = '/my/team/people'
) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(o)) body.set(k, v);
	const request = new Request(url(path), { method: 'POST', body });
	return (fn as (e: unknown) => Promise<unknown>)({
		request,
		locals: locals(roles),
		url: url(path)
	});
};
async function outcome(p: () => unknown): Promise<unknown> {
	try {
		const r = (await p()) as { status?: number } | undefined;
		return typeof r?.status === 'number' ? r.status : 'ok';
	} catch (e) {
		if (isRedirect(e)) return `${e.status} ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
const count = (sql: string) => (env.DB.raw.prepare(sql).get() as { n: number }).n;

beforeEach(async () => {
	env.DB = memoryD1();
	const s = structuredClone(fixture) as Snapshot;
	for (const rota of ['Bailey', 'Quinn'])
		s.people.push({
			rota,
			full: `${rota} Example`,
			status: 'Not on rota',
			email: `${rota.toLowerCase()}.band@example.com`,
			services: '',
			maxPerMonth: '',
			best: '',
			prefs: { never: '', notWith: '', notRunning: '', with: '', fav: '' },
			until: null,
			colour: ''
		});
	await seedRota(env.DB, s);
	await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: true }, 'test', 'Pat');
	await setBandMember(env.DB, { rota: 'Bailey', on: true, expected: false, by: 'Pat' });
	const key = (await choirPicks(env.DB, env.BETTER_AUTH_SECRET)).find(
		(p) => p.label === 'Quinn'
	)?.key;
	if (!key) throw new Error('no pick for Quinn');
	await addChoirMember(env.DB, {
		roles: worshipLead,
		key,
		salt: env.BETTER_AUTH_SECRET,
		by: 'Pat'
	});
});

describe('the band desk data', () => {
	it('a worship leader and an admin get the band, and only they do', async () => {
		for (const roles of [worshipLead, admin]) {
			const d = await bandPeopleDesk(locals(roles));
			expect(d?.members.map((m) => m.rota)).toEqual(['Bailey']);
			expect(d?.positions.length).toBeGreaterThan(0);
		}
		for (const [who, roles] of NOT_LEADS)
			expect(await bandPeopleDesk(locals(roles)), who).toBeNull();
	});

	it('is left out while the band rota is switched off, like the old 404', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect(await bandPeopleDesk(locals(worshipLead))).toBeNull();
	});
});

describe('the choir desk data', () => {
	it('a worship leader and an admin get the list and four Sundays, and only they do', async () => {
		for (const roles of [worshipLead, admin]) {
			const d = await choirDesk(locals(roles));
			expect(d?.members.map((m) => m.label)).toEqual(['Quinn']);
			expect(d?.sundays).toHaveLength(4);
			expect(JSON.stringify(d)).not.toContain('@');
		}
		for (const [who, roles] of NOT_LEADS) expect(await choirDesk(locals(roles)), who).toBeNull();
	});

	it('works with the band rota off, like the old page', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect((await choirDesk(locals(worshipLead)))?.members).toHaveLength(1);
	});
});

describe('every action re-checks its capability', () => {
	it('the band actions refuse everyone else under both sets of names', async () => {
		const sets = [Object.values(bandPeopleActions), Object.values(bandPeopleNewActions)];
		for (const fns of sets)
			for (const fn of fns)
				for (const [who, roles] of NOT_LEADS)
					expect([403, 404], who).toContain(
						await outcome(() => post(fn, roles, { rota: 'Bailey' }))
					);
		expect(count(`SELECT COUNT(*) AS n FROM band_members WHERE archived_at IS NOT NULL`)).toBe(0);
	});

	it('the choir actions refuse everyone else under both sets of names', async () => {
		const key = (await choirLines(env.DB, env.BETTER_AUTH_SECRET))[0]!.key;
		for (const fns of [Object.values(choirActions), Object.values(choirNewActions)])
			for (const fn of fns)
				for (const [who, roles] of NOT_LEADS)
					expect([403, 404], who).toContain(
						await outcome(() => post(fn, roles, { person: key, answer: 'yes', date: '2999-01-06' }))
					);
		expect(count(`SELECT COUNT(*) AS n FROM choir_sundays`)).toBe(0);
	});

	it('the old names and the new names are the same writers', () => {
		expect(Object.keys(bandPeopleActions).sort()).toEqual([
			'add',
			'invite',
			'prefs',
			'remove',
			'skill'
		]);
		expect(Object.keys(bandPeopleNewActions).sort()).toEqual([
			'bandAdd',
			'bandInvite',
			'bandPrefs',
			'bandRemove',
			'bandSkill'
		]);
		expect(bandPeopleNewActions.bandSkill).toBe(bandPeopleActions.skill);
		expect(choirNewActions.choirRecord).toBe(choirActions.record);
		expect(Object.keys(choirActions).sort()).toEqual(['add', 'end', 'record']);
		expect(oldBand.actions).toBe(bandPeopleActions);
		expect(oldChoir.actions).toBe(choirActions);
		expect(servicePage.actions.choirRecord).toBe(choirNewActions.choirRecord);
	});

	it('a worship leader can use the new names and sets the same things', async () => {
		expect(
			await outcome(() =>
				post(bandPeopleNewActions.bandSkill, worshipLead, {
					rota: 'Bailey',
					positionId: 'leader',
					level: 'plays',
					expected: ''
				})
			)
		).toBe('ok');
		expect(count(`SELECT COUNT(*) AS n FROM band_skills`)).toBe(1);
	});
});

describe('the old addresses', () => {
	it('forward with the query kept and the keys that name the view replaced', async () => {
		const band = (q: string) =>
			outcome(() =>
				oldBand.load({
					locals: locals(worshipLead),
					url: url(`/admin/worship/band/people${q}`)
				} as never)
			);
		expect(await band('')).toBe('308 /my/team/people?team=worship&view=band');
		expect(await band('?q=Sam&view=x&team=av')).toBe(
			'308 /my/team/people?q=Sam&team=worship&view=band'
		);
		const choir = outcome(() =>
			oldChoir.load({
				locals: locals(worshipLead),
				url: url('/admin/worship/band/choir?x=1')
			} as never)
		);
		expect(await choir).toBe('308 /my/team/people?x=1&team=worship&view=choir');
		expect(bandPeopleForward(url('/a?%2Fadd=&k=v'))).toBe(
			'/my/team/people?k=v&team=worship&view=band'
		);
		expect(choirForward(url('/a'))).toBe('/my/team/people?team=worship&view=choir');
	});

	it('still refuse whoever was refused before', async () => {
		for (const [who, roles] of NOT_LEADS) {
			expect([403, 404], who).toContain(
				await outcome(() => oldBand.load({ locals: locals(roles), url: url('/x') } as never))
			);
			expect([403, 404], who).toContain(
				await outcome(() => oldChoir.load({ locals: locals(roles), url: url('/x') } as never))
			);
		}
	});
});

describe('the choir on the service page', () => {
	const SUNDAY = '2026-12-20';
	const TODAY = '2026-12-19';
	const viewer = (roles: AnyRole[], acting = false) => ({
		roles,
		rota: 'Pat Kim',
		person: 'Pat Kim',
		acting
	});
	const S = env.BETTER_AUTH_SECRET;

	it('is for choir.manage only, on a coming Sunday only, and never for a guardian', async () => {
		const part = await choirPart(env.DB, viewer(worshipLead), SUNDAY, TODAY, S);
		expect(part?.people.map((p) => p.label)).toEqual(['Quinn']);
		expect(part?.waiting).toBe(1);
		expect(await choirPart(env.DB, viewer(admin), SUNDAY, TODAY, S)).not.toBeNull();
		for (const [who, roles] of NOT_LEADS)
			expect(await choirPart(env.DB, viewer(roles), SUNDAY, TODAY, S), who).toBeNull();
		expect(await choirPart(env.DB, viewer(worshipLead, true), SUNDAY, TODAY, S)).toBeNull();
		expect(await choirPart(env.DB, viewer(worshipLead), '2026-12-18', TODAY, S)).toBeNull();
		// A Wednesday is no choir day.
		expect(await choirPart(env.DB, viewer(worshipLead), '2026-12-23', TODAY, S)).toBeNull();
	});

	it('a recorded answer is the same write as the choir list made, and shows on the card', async () => {
		const key = (await choirLines(env.DB, S))[0]!.key;
		const wrote = await post(
			servicePage.actions.choirRecord,
			worshipLead,
			{
				person: key,
				answer: 'yes',
				date: '2999-01-06'
			},
			'/my/schedule/2999-01-06'
		);
		expect(wrote).toMatchObject({ message: 'Recorded.' });
		expect(
			count(`SELECT COUNT(*) AS n FROM choir_sundays WHERE date = '2999-01-06' AND answer = 'yes'`)
		).toBe(1);
		const part = await choirPart(env.DB, viewer(worshipLead), '2999-01-06', TODAY, S);
		expect(part?.yes).toEqual(['Quinn']);
		expect(part?.people[0]?.recordedBy).toBeTruthy();
	});

	it('refuses a leader of another team on the service page too', async () => {
		const key = (await choirLines(env.DB, S))[0]!.key;
		expect(
			await outcome(() =>
				post(
					servicePage.actions.choirRecord,
					avLead,
					{ person: key, answer: 'yes', date: '2999-01-06' },
					'/my/schedule/2999-01-06'
				)
			)
		).toBe(403);
		expect(count(`SELECT COUNT(*) AS n FROM choir_sundays`)).toBe(0);
	});
});
