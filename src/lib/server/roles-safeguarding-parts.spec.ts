// Roles and teams and Safeguarding, one page each with up to three parts (step 11, part 2): every kind of
// person opens exactly the parts they held a page for, a part they may not have is absent from the data
// (not hidden on screen), and every action of every part refuses a person without its capability. The old
// addresses forward with their query and still export their actions. Real load and actions over the real
// migrations. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const roles = await import('../../routes/(admin)/admin/people/roles/+page.server.js');
const safeguarding = await import('../../routes/(admin)/admin/people/safeguarding/+page.server.js');
const oldTeam = await import('../../routes/(admin)/admin/people/team/+page.server.js');
const oldTeams = await import('../../routes/(admin)/admin/content/teams/+page.server.js');
const oldUnder18 = await import('../../routes/(admin)/admin/people/under-18/+page.server.js');
const oldChildren = await import('../../routes/(admin)/admin/people/children/+page.server.js');

// The kinds of person (the brief's list: a plain member, a lead of another team, the right lead, an
// admin, a pastor, church staff), plus an AV leader (coordinator) and an editor.
const PEOPLE: Record<string, AnyRole[]> = {
	member: rolesOf('volunteer'),
	avMember: rolesOf('volunteer', [], ['av:member']),
	creativeLead: rolesOf('volunteer', [], ['creative:member', 'creative:lead']),
	worshipLead: rolesOf('volunteer', [], ['worship:member', 'worship:lead']),
	avLeader: rolesOf('coordinator'),
	admin: rolesOf('admin'),
	pastor: ['guest', 'pastor'],
	staff: ['guest', 'viewer'],
	editor: ['guest', 'editor']
};

// What each may open: the parts of Roles and teams (roles, team, teams) and of Safeguarding (dates,
// under 18s, linked children). `null` means the whole page is refused.
const ROLES_PARTS: Record<string, [boolean, boolean, boolean] | null> = {
	member: null,
	avMember: null,
	creativeLead: [false, true, false],
	worshipLead: [false, true, false],
	avLeader: [false, false, true],
	admin: [true, false, true],
	pastor: null,
	staff: null,
	editor: null
};
// (A Creative or Worship leader holds none of the three: minors.read is the AV leaders', admins' and pastor's.)
const SAFE_PARTS: Record<string, [boolean, boolean, boolean] | null> = {
	member: null,
	avMember: null,
	creativeLead: null,
	worshipLead: null,
	avLeader: [true, true, true],
	admin: [true, true, true],
	pastor: [false, true, false],
	staff: null,
	editor: null
};

const locals = (r: AnyRole[], actor = false): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat Kim' },
	rota: 'Pat Kim',
	role: r.includes('admin')
		? 'admin'
		: r.includes('coordinator')
			? 'coordinator'
			: r.includes('volunteer')
				? 'volunteer'
				: 'guest',
	roles: r,
	shared: false,
	onRota: r.includes('volunteer'),
	actor: actor ? { key: 'k', name: 'Sam' } : null
});
const url = (path: string) => new URL(`https://hub.example${path}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const open = (mod: any, r: AnyRole[], path: string) =>
	mod.load({ url: url(path), locals: locals(r), depends: () => {}, params: {} });
const post = (
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	mod: any,
	name: string,
	r: AnyRole[],
	path: string,
	fields: Record<string, string> = {},
	actor = false
) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	return mod.actions[name]({
		request: new Request(url(path), { method: 'POST', body }),
		locals: locals(r, actor),
		url: url(path)
	});
};
/** 'refused' (a 403, or a redirect to sign in), or 'answered' (the action ran and said something). */
async function verdict(p: () => unknown): Promise<'refused' | 'answered'> {
	try {
		await p();
		return 'answered';
	} catch (e) {
		if (isRedirect(e) || (isHttpError(e) && (e.status === 403 || e.status === 404)))
			return 'refused';
		throw e;
	}
}
async function redirectOf(p: () => unknown): Promise<string> {
	try {
		await p();
		return 'no redirect';
	} catch (e) {
		if (isRedirect(e)) return `${e.status} ${e.location}`;
		if (isHttpError(e)) return `http ${e.status}`;
		throw e;
	}
}

beforeEach(() => {
	env.DB = memoryD1();
});

describe('Roles and teams: each person gets exactly their parts', () => {
	for (const [who, parts] of Object.entries(ROLES_PARTS)) {
		it(`${who}`, async () => {
			const r = PEOPLE[who];
			const path = '/admin/people/roles';
			if (!parts) {
				expect(await verdict(() => open(roles, r, path))).toBe('refused');
				return;
			}
			const d = await open(roles, r, path);
			expect([!!d.rolesDesk, !!d.yourTeam, !!d.manageTeams]).toEqual(parts);
			expect([d.parts.roles, d.parts.team, d.parts.teams]).toEqual(parts);
			// The Roles fields keep their old top-level shape, only with roles.manage.
			expect(!!d.rows).toBe(parts[0]);
			if (parts[0]) {
				for (const k of ['rows', 'holds', 'holdKinds', 'youthOn', 'problems', 'ended'])
					expect(d, k).toHaveProperty(k);
			}
			// A part they lack carries nothing: not an empty list, no field at all.
			if (!parts[0])
				for (const k of ['rows', 'holds', 'problems', 'ended']) expect(d).not.toHaveProperty(k);
		});
	}

	it('an admin has no "Your team": Roles is the page, as the old address sent them there', async () => {
		const d = await open(roles, PEOPLE.admin, '/admin/people/roles?view=team');
		expect(d.yourTeam).toBeNull();
		expect(d.rolesDesk).toBeTruthy();
	});

	it('every action of every part refuses a person without its capability', async () => {
		const path = '/admin/people/roles';
		const byPart: [string, number, string[]][] = [
			['roles', 0, ['set', 'add', 'emailHold', 'preview']],
			['team', 1, ['teamAdd', 'teamRemove', 'teamEmailHold']],
			['teams', 2, ['manageTeamAdd', 'manageTeamRename', 'manageTeamRetire', 'manageTeamBringBack']]
		];
		// The capability behind each action is the part's own (a lead holds teams.lead, an admin all).
		const holds: Record<string, [boolean, boolean, boolean]> = {
			member: [false, false, false],
			avMember: [false, false, false],
			creativeLead: [false, true, false],
			worshipLead: [false, true, false],
			avLeader: [false, false, true],
			admin: [true, true, true],
			pastor: [false, false, false],
			staff: [false, false, false],
			editor: [false, false, false]
		};
		for (const [who, r] of Object.entries(PEOPLE))
			for (const [part, i, names] of byPart)
				for (const name of names) {
					const v = await verdict(() => post(roles, name, r, path, { key: 'xyz', name: 'Sam' }));
					expect(v, `${who} ${part} ${name}`).toBe(holds[who][i] ? 'answered' : 'refused');
				}
	});
});

describe('Roles and teams: the old addresses', () => {
	it('/admin/people/team forwards to ?view=team and keeps the other query', async () => {
		expect(
			await redirectOf(() => open(oldTeam, PEOPLE.creativeLead, '/admin/people/team?x=1'))
		).toBe('308 /admin/people/roles?x=1&view=team');
		// The old page's refusal is unchanged.
		for (const who of ['member', 'avLeader', 'pastor', 'staff'])
			expect(await verdict(() => open(oldTeam, PEOPLE[who], '/admin/people/team'))).toBe('refused');
	});

	it('/admin/content/teams forwards to ?view=teams', async () => {
		expect(
			await redirectOf(() => open(oldTeams, PEOPLE.avLeader, '/admin/content/teams?view=x&a=b'))
		).toBe('308 /admin/people/roles?a=b&view=teams');
		for (const who of ['member', 'creativeLead', 'pastor'])
			expect(await verdict(() => open(oldTeams, PEOPLE[who], '/admin/content/teams'))).toBe(
				'refused'
			);
	});

	it('still exports the old action names, each refusing as before', async () => {
		for (const [who, r] of Object.entries(PEOPLE)) {
			const lead = who === 'creativeLead' || who === 'worshipLead' || who === 'admin';
			for (const name of ['teamAdd', 'teamRemove', 'emailHold'])
				expect(
					await verdict(() => post(oldTeam, name, r, '/admin/people/team')),
					`${who} ${name}`
				).toBe(lead ? 'answered' : 'refused');
			const manage = who === 'avLeader' || who === 'admin';
			for (const name of ['add', 'rename', 'retire', 'bringBack'])
				expect(
					await verdict(() =>
						post(oldTeams, name, r, '/admin/content/teams', { key: 'xyz', name: 'S' })
					),
					`${who} ${name}`
				).toBe(manage ? 'answered' : 'refused');
		}
	});
});

describe('Safeguarding: each person gets exactly their parts', () => {
	for (const [who, parts] of Object.entries(SAFE_PARTS)) {
		it(`${who}`, async () => {
			const r = PEOPLE[who];
			const path = '/admin/people/safeguarding';
			if (!parts) {
				expect(await verdict(() => open(safeguarding, r, path))).toBe('refused');
				return;
			}
			const d = await open(safeguarding, r, path);
			expect([!!d.datesDesk, !!d.under18, !!d.children]).toEqual(parts);
			expect([d.parts.dates, d.parts.under18, d.parts.children]).toEqual(parts);
			// The Dates fields keep their old top-level shape, only with safeguarding.manage.
			expect(!!d.dates).toBe(parts[0]);
			if (!parts[0])
				for (const k of ['dates', 'trainings', 'people', 'today']) expect(d).not.toHaveProperty(k);
		});
	}

	it('a pastor reads only the Under 18s list, with no guardian detail', async () => {
		const d = await open(safeguarding, PEOPLE.pastor, '/admin/people/safeguarding?view=under-18');
		expect(d.under18).toBeTruthy();
		expect(d.children).toBeNull();
		expect(d.datesDesk).toBeNull();
	});

	it('every action of every part refuses a person without its capability, and a guardian acting as a child', async () => {
		const path = '/admin/people/safeguarding';
		const dates = ['addDate', 'endDate', 'addTraining', 'endTraining'];
		const kids = ['childOk', 'childDecline', 'childKeep', 'childSignOut', 'childEnd'];
		for (const [who, r] of Object.entries(PEOPLE)) {
			const parts = SAFE_PARTS[who];
			for (const name of dates)
				expect(await verdict(() => post(safeguarding, name, r, path)), `${who} ${name}`).toBe(
					parts?.[0] ? 'answered' : 'refused'
				);
			for (const name of kids) {
				expect(await verdict(() => post(safeguarding, name, r, path)), `${who} ${name}`).toBe(
					parts?.[2] ? 'answered' : 'refused'
				);
				// A guardian looking at a child's hub never does these, whatever the child could.
				expect(
					await verdict(() => post(safeguarding, name, r, path, {}, true)),
					`${who} ${name} acting`
				).toBe('refused');
			}
		}
	});
});

describe('Safeguarding: the old addresses', () => {
	it('/admin/people/under-18 forwards to ?view=under-18 with its query', async () => {
		expect(
			await redirectOf(() => open(oldUnder18, PEOPLE.pastor, '/admin/people/under-18?q=a'))
		).toBe('308 /admin/people/safeguarding?q=a&view=under-18');
		for (const who of ['member', 'staff', 'editor'])
			expect(await verdict(() => open(oldUnder18, PEOPLE[who], '/admin/people/under-18'))).toBe(
				'refused'
			);
	});

	it('/admin/people/children forwards to ?view=children and keeps its actions', async () => {
		expect(
			await redirectOf(() => open(oldChildren, PEOPLE.avLeader, '/admin/people/children'))
		).toBe('308 /admin/people/safeguarding?view=children');
		for (const who of ['creativeLead', 'pastor', 'member'])
			expect(await verdict(() => open(oldChildren, PEOPLE[who], '/admin/people/children'))).toBe(
				'refused'
			);
		for (const [who, r] of Object.entries(PEOPLE))
			for (const name of ['ok', 'decline', 'keep', 'signOut', 'end']) {
				const parts = SAFE_PARTS[who];
				expect(
					await verdict(() => post(oldChildren, name, r, '/admin/people/children')),
					`${who} ${name}`
				).toBe(parts?.[2] ? 'answered' : 'refused');
				expect(
					await verdict(() => post(oldChildren, name, r, '/admin/people/children', {}, true)),
					`${who} ${name} acting`
				).toBe('refused');
			}
	});
});
