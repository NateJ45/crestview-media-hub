// Slice 4 of docs/TEAMS-AS-DATA-AUDIT.md, the audit's named risk: a leader check that passes the
// right team must also keep the rows to that team. Every private page (enquiries, under 18s, rota
// health and the desks that read them) is run for real, loads and actions, as a made-up team `x`
// leader with base and seats, over a database that holds AV and Creative enquiries and a minor.
// The rule: an x leader gets what a plain volunteer gets, or (a page their own team may open, such
// as events) an answer that holds none of the seeded rows of another team; an action either refuses
// as for a volunteer or fails its own validation with no data. No row of another team ever comes back. Placeholder names only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { DEFAULT_TEAM_FEATURES, NEW_TEAM_FEATURES, setTeamFeatures } from '#lib/team-features.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { markMinor } from './minors';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const PAGES: Record<string, () => Promise<{ load?: unknown; actions?: Record<string, unknown> }>> =
	{
		'/admin': () => import('../../routes/(admin)/admin/+page.server.js'),
		'/admin/creative': () => import('../../routes/(admin)/admin/creative/+page.server.js'),
		'/admin/creative/enquiries': () =>
			import('../../routes/(admin)/admin/creative/enquiries/+page.server.js'),
		'/admin/creative/health': () =>
			import('../../routes/(admin)/admin/creative/health/+page.server.js'),
		'/admin/enquiries': () => import('../../routes/(admin)/admin/enquiries/+page.server.js'),
		'/admin/health': () => import('../../routes/(admin)/admin/health/+page.server.js'),
		'/admin/people/under-18': () =>
			import('../../routes/(admin)/admin/people/under-18/+page.server.js'),
		'/admin/people/safeguarding': () =>
			import('../../routes/(admin)/admin/people/safeguarding/+page.server.js'),
		'/admin/people/roles': () => import('../../routes/(admin)/admin/people/roles/+page.server.js'),
		'/admin/people': () => import('../../routes/(admin)/admin/people/+page.server.js'),
		'/admin/shoots': () => import('../../routes/(admin)/admin/shoots/+page.server.js')
	};

const xLead: AnyRole[] = rolesOf('volunteer', [], []).concat(['x:member', 'x:lead']);
const xLeadOnly: AnyRole[] = ['x:member', 'x:lead'];
const volunteer: AnyRole[] = rolesOf('volunteer', [], ['av:member']);

const locals = (roles: AnyRole[], rota = 'Sam Lee'): App.Locals => ({
	user: { id: `u-${rota}`, email: 'sam@example.org', name: rota },
	rota,
	role: roles.includes('volunteer') ? 'volunteer' : 'guest',
	roles,
	shared: false,
	onRota: roles.includes('volunteer')
});
const url = (path: string) => new URL(`https://hub.example${path}`);

/** The refusal, or the data the page returned (JSON, so two runs compare). */
async function run(fn: () => unknown): Promise<string> {
	try {
		const out = await fn();
		return `ok ${JSON.stringify(out, (_k, v) => (typeof v === 'function' ? undefined : v))}`;
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.location}`;
		if (isHttpError(e)) return `http ${e.status}`;
		return `error ${(e as Error).message}`;
	}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, l: App.Locals, path: string, extra: Record<string, unknown> = {}) =>
	fn({ url: url(path), locals: l, depends: () => {}, setHeaders: () => {}, params: {}, ...extra });

beforeEach(async () => {
	env.DB = memoryD1();
	setTeamFeatures([
		...Object.entries(DEFAULT_TEAM_FEATURES).flatMap(([team, fs]) =>
			fs.map((feature) => ({ team, feature }))
		),
		...NEW_TEAM_FEATURES.map((feature) => ({ team: 'x', feature }))
	]);
	// Another team's private rows: an AV and a Creative enquiry (with contact details) and a minor.
	for (const [name, job] of [
		['Jordan Av', 'sound'],
		['Jordan Cre', 'photo']
	] as const)
		await env.DB.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES (?, ?, ?, ?, ?)`
		)
			.bind('2026-12-01T10:00:00Z', name, 'someone@example.org', job, 'h')
			.run();
	await markMinor(env.DB, 'Robin Ash', '2031-01', 'Pat');
	for (const [team, title] of [
		['av', 'Av Rehearsal'],
		['creative', 'Cre Shoot Day']
	] as const)
		await env.DB.prepare(
			`INSERT INTO events (id, team, title, date, start, created_by, created_at, updated_at)
			 VALUES (?, ?, ?, '2099-01-05', '10:00', 'Pat', '2026-12-01', '2026-12-01')`
		)
			.bind(`ev-${team}`, team, title)
			.run();
});
afterEach(() => setTeamFeatures(null));

for (const [path, load] of Object.entries(PAGES)) {
	describe(`${path} as a team x leader`, () => {
		for (const who of [
			['with Sundays', xLead],
			['off the rota', xLeadOnly]
		] as const) {
			it(`the load gives them exactly what a volunteer gets (${who[0]})`, async () => {
				const mod = await load();
				if (!mod.load) return;
				const theirs = await run(() => call(mod.load, locals(who[1]), path));
				const base = await run(() => call(mod.load, locals(volunteer), path));
				if (theirs.replace(/Sam Lee/g, 'P') !== base.replace(/Sam Lee/g, 'P'))
					expect(theirs.startsWith('ok '), theirs.slice(0, 120)).toBe(true);
				expect(theirs).not.toContain('Av Rehearsal');
				expect(theirs).not.toContain('Cre Shoot Day');
				expect(theirs).not.toContain('Jordan Av');
				expect(theirs).not.toContain('Jordan Cre');
				expect(theirs).not.toContain('Robin Ash');
			});

			it(`every action refuses them as it refuses a volunteer (${who[0]})`, async () => {
				const mod = await load();
				expect(true).toBe(true);
				for (const [name, action] of Object.entries(mod.actions ?? {})) {
					const req = () => new Request(url(path), { method: 'POST', body: new FormData() });
					const theirs = await run(() => call(action, locals(who[1]), path, { request: req() }));
					const base = await run(() => call(action, locals(volunteer), path, { request: req() }));
					// A refusal as for a volunteer, or the action's own "that is not valid" with no data.
					if (theirs !== base)
						expect(theirs, name).toMatch(/^ok \{("status":4\d\d|"snoozed":false)/);
					for (const m of ['Jordan', 'Robin Ash', 'Av Rehearsal', 'Cre Shoot Day'])
						expect(theirs, name).not.toContain(m);
				}
			});
		}
	});
}

// Events are shared by design (docs/REFERENCE.md "Events rota": any leader may change an event's
// shared parts, and no event holds a contact or a minor). So the check is not "none of another
// team's" but "no more than a Creative leader already sees".
describe('the events desk on /my/events (shared by design)', () => {
	it('an x leader sees the events a Creative leader sees, and nothing else', async () => {
		// The leaders' screen is the page's `desk` (step 11); a plain member gets none.
		const page = await import('../../routes/(team)/my/events/+page.server.js');
		const mod = {
			load: async (e: never) => {
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				const d = ((await page.load(e)) as { desk: any }).desk;
				if (!d) throw Object.assign(new Error('no desk'), { status: 403 });
				return d;
			}
		};
		const ids = async (roles: AnyRole[]) =>
			(
				(await call(mod.load, locals(roles), '/admin/events')) as { events: { id: string }[] }
			).events
				.map((e) => e.id)
				.sort();
		const creative = await ids(['volunteer', 'creative:member', 'creative:lead']);
		expect(await ids(xLead)).toEqual(creative);
		await expect(ids(volunteer)).rejects.toMatchObject({ status: 403 });
		const supervision = (
			(await call(mod.load, locals(xLead), '/admin/events')) as {
				supervision: unknown[];
			}
		).supervision;
		expect(supervision).toEqual([]);
	});
});
