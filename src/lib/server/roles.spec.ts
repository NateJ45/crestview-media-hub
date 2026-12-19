// Granted roles and the capability map: every capability for every role, the guard every
// load and action uses, and role_grants over the real migrations (node:sqlite).
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import {
	CAPABILITIES,
	CAPABILITY_NAMES,
	can,
	guardCan,
	isGivableGrant,
	withTeamRoles,
	roleLabel,
	rolesOf,
	type AnyRole,
	type Capability
} from './access';
import { requireCan } from './guards';
import { memoryD1 } from './d1-sqlite.testutil';
import { grantRole, grantsFor, listGrants, revokeGrant } from './role-grants';
import { adminGroupsFor, adminPagesFor } from '../../routes/(admin)/admin/nav.js';

// The whole map, written out by hand so a change to CAPABILITIES has to change this too.
const EXPECTED: Record<Capability, AnyRole[]> = {
	'team.enter': ['volunteer', 'coordinator', 'admin'],
	'admin.enter': [
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:lead',
		'creative:lead',
		'youth:lead',
		'pastor'
	],
	'worship.enter': ['worship:member', 'worship:lead', 'coordinator', 'admin', 'pastor'],
	'rota.read': ['coordinator', 'admin', 'pastor'],
	'mail.problems': ['coordinator', 'admin'],
	'rota.edit': ['coordinator', 'admin'],
	'roster.edit': ['coordinator', 'admin'],
	'setup.edit': ['coordinator', 'admin'],
	'services.read': ['coordinator', 'admin', 'pastor', 'creative:lead', 'worship:lead'],
	'services.edit': ['coordinator', 'admin', 'creative:lead', 'worship:lead'],
	// Slice 4 (docs/TEAMS-AS-DATA-AUDIT.md): jobs.av, jobs.creative and jobs.worship became one row
	// asked with the team (a team role below is asked for its own team).
	'jobs.manage': ['coordinator', 'admin', 'creative:lead', 'worship:lead'],
	'enquiries.read': ['coordinator', 'admin', 'pastor'],
	'report.read': ['coordinator', 'admin', 'viewer', 'pastor'],
	'health.read': ['coordinator', 'admin', 'pastor'],
	'staff.overview': ['coordinator', 'admin', 'viewer', 'pastor'],
	'guides.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'guides.edit': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'guides.publish': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'checklists.edit': ['coordinator', 'admin', 'editor'],
	// AV only (docs/TEAM-AUDIENCES-PLAN.md slice 5): the AV team, never the base volunteer.
	'checklists.use': ['av:member', 'coordinator', 'admin'],
	'settings.edit': ['coordinator', 'admin', 'editor'],
	'settings.safeguarding': ['coordinator', 'admin'],
	'order.edit': ['coordinator', 'admin', 'editor', 'worship:lead'],
	'pages.edit': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'pages.publish': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'pages.publish.home': ['admin'],
	'privacy.publish': ['admin'],
	'media.upload': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'training.edit': ['coordinator', 'admin', 'editor'],
	'glossary.edit': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'verses.edit': ['coordinator', 'admin', 'editor', 'creative:lead'],
	'staff.edit': ['coordinator', 'admin'],
	'courses.review': ['coordinator', 'admin', 'editor', 'worship:lead'],
	'worship.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead',
		'pastor'
	],
	// worship.news and creative.news became team.news, asked with the team.
	'team.news': ['worship:lead', 'creative:lead', 'coordinator', 'admin', 'editor'],
	'band.read': [
		'worship:member',
		'worship:lead',
		'coordinator',
		'admin',
		'creative:lead',
		'pastor'
	],
	'music.read': ['worship:member', 'worship:lead', 'coordinator', 'admin', 'pastor'],
	'band.manage': ['worship:lead', 'admin'],
	'band.people': ['worship:lead', 'admin'],
	'band.enquiries': ['worship:lead', 'admin'],
	'choir.manage': ['worship:lead', 'admin'],
	'worship.guides': ['worship:lead', 'coordinator', 'admin', 'editor'],
	'worship.manage': ['coordinator', 'admin', 'worship:lead'],
	'worship.desk': ['coordinator', 'admin', 'worship:lead', 'viewer', 'pastor'],
	'worship.ai': ['admin'],
	'worship.planning': ['admin'],
	'news.edit': ['coordinator', 'admin', 'editor'],
	'news.write': ['worship:lead', 'creative:lead', 'coordinator', 'admin', 'editor'],
	'emails.edit': ['coordinator', 'admin'],
	'emails.manage': ['coordinator', 'admin'],
	'content.list': ['coordinator', 'admin', 'editor', 'worship:lead', 'creative:lead'],
	'shoots.read': ['creative:member', 'creative:lead', 'coordinator', 'admin', 'pastor'],
	'shoots.manage': ['coordinator', 'admin', 'creative:lead'],
	'shoots.claim': ['creative:member', 'creative:lead', 'coordinator', 'admin'],
	'prep.read': ['volunteer', 'coordinator', 'admin', 'creative:member', 'creative:lead', 'pastor'],
	'prep.manage': ['coordinator', 'admin', 'creative:lead'],
	'loop.view': ['volunteer', 'coordinator', 'admin', 'pastor', 'creative:member', 'creative:lead'],
	'loop.manage': ['coordinator', 'admin', 'creative:lead'],
	'brand.read': [
		'creative:member',
		'creative:lead',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'pastor'
	],
	'brand.edit': ['coordinator', 'admin', 'creative:lead'],
	'galleries.read': [
		'av:member',
		'creative:member',
		'creative:lead',
		'worship:member',
		'worship:lead',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'pastor'
	],
	'galleries.manage': ['coordinator', 'admin', 'creative:lead'],
	'requests.send': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'creative:member',
		'creative:lead',
		'worship:member',
		'worship:lead'
	],
	'requests.manage': ['coordinator', 'admin', 'creative:lead'],
	'fieldcards.edit': ['coordinator', 'admin', 'creative:lead'],
	'chat.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'chat.post': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'chat.react': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'chat.rooms.manage': ['coordinator', 'admin', 'creative:lead', 'worship:lead'],
	'chat.moderate': ['coordinator', 'admin', 'worship:lead', 'creative:lead'],
	'chat.oversee': ['coordinator', 'admin', 'worship:lead', 'creative:lead'],
	'chat.voice': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'chat.ai': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead'
	],
	'chat.ai.draft': ['coordinator', 'admin'],
	'events.read': ['volunteer', 'coordinator', 'admin', 'pastor'],
	'events.manage': ['coordinator', 'admin', 'creative:lead', 'worship:lead'],
	'events.all': ['coordinator', 'admin'],
	'events.view.all': ['coordinator', 'admin', 'pastor'],
	'social.read': ['creative:member', 'creative:lead', 'coordinator', 'admin', 'pastor'],
	'social.manage': ['coordinator', 'admin', 'creative:lead'],
	'reviews.read': ['creative:member', 'creative:lead', 'coordinator', 'admin', 'pastor'],
	'reviews.approve': ['coordinator', 'admin', 'creative:lead'],
	'social.youth.make': ['youth:member', 'youth:lead', 'coordinator', 'admin'],
	'social.youth.approve': ['youth:lead', 'admin'],
	'social.youth.oversee': ['youth:lead', 'coordinator', 'admin'],
	'clips.approve': ['coordinator', 'admin', 'creative:lead', 'viewer', 'pastor'],
	'team.directory': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'news.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'insights.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead'
	],
	'profiles.moderate': ['coordinator', 'admin'],
	'notices.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'youth:member',
		'youth:lead',
		'pastor'
	],
	'push.manage': ['admin'],
	'meetings.edit': ['coordinator', 'admin'],
	'firstSunday.edit': ['coordinator', 'admin', 'editor'],
	'newcomers.manage': ['coordinator', 'admin'],
	'feedback.send': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead'
	],
	'feedback.triage': ['coordinator', 'admin', 'creative:lead'],
	'gear.read': ['av:member', 'coordinator', 'admin', 'pastor'],
	'faults.report': ['av:member', 'coordinator', 'admin'],
	'todos.read': [
		'volunteer',
		'coordinator',
		'admin',
		'creative:member',
		'creative:lead',
		'worship:member',
		'worship:lead'
	],
	'todos.manage': ['coordinator', 'admin'],
	'gear.manage': ['coordinator', 'admin'],
	'faults.manage': ['coordinator', 'admin'],
	'panic.edit': ['coordinator', 'admin'],
	'songs.manage': ['coordinator', 'admin'],
	'licences.manage': ['coordinator', 'admin'],
	'library.read': ['volunteer', 'coordinator', 'admin', 'worship:member', 'worship:lead', 'pastor'],
	'library.manage': ['coordinator', 'admin'],
	'search.manage': ['coordinator', 'admin'],
	'search.ai': ['admin'],
	'service.read': [
		'volunteer',
		'coordinator',
		'admin',
		'av:member',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'live.follow': ['av:member', 'coordinator', 'admin', 'worship:member', 'worship:lead', 'pastor'],
	'live.call': ['coordinator', 'admin'],
	'stage.send': ['coordinator', 'admin'],
	'learning.assign': ['coordinator', 'admin'],
	'booth.status': ['av:member', 'coordinator', 'admin', 'pastor'],
	'integrations.manage': ['admin'],
	'captions.run': ['coordinator', 'admin'],
	'captions.switch': ['admin'],
	'captions.transcripts': ['coordinator', 'admin'],
	'minors.read': ['coordinator', 'admin', 'pastor'],
	'minors.manage': ['coordinator', 'admin'],
	'guardians.manage': ['coordinator', 'admin'],
	'safeguarding.manage': ['coordinator', 'admin'],
	'swaps.use': ['av:member', 'creative:member', 'creative:lead', 'coordinator', 'admin'],
	'swaps.approve': ['coordinator', 'admin'],
	'rota.draft': ['coordinator', 'admin'],
	'practice.play': ['volunteer', 'coordinator', 'admin'],
	'thanks.receive': ['volunteer', 'coordinator', 'admin'],
	'thanks.give': ['coordinator', 'admin'],
	'recap.own': ['volunteer', 'coordinator', 'admin'],
	'recap.manage': ['coordinator', 'admin'],
	'stream.read': ['coordinator', 'admin', 'pastor'],
	'stream.edit': ['coordinator', 'admin'],
	'tours.use': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'youth:member',
		'youth:lead',
		'pastor'
	],
	'academy.guest': ['worship:member', 'worship:lead', 'creative:member', 'creative:lead'],
	'courses.creative': ['creative:member', 'creative:lead'],
	'tours.counts': ['coordinator', 'admin', 'creative:lead'],
	'roles.manage': ['admin'],
	// teams.lead (docs/TEAMS-PLAN.md answer 2): the three leads, because each can add and remove
	// members of their OWN team only (the team and the member level are re-checked on the server
	// by mayManageTeamMember), plus admins, who manage every team on the Roles screen. Never
	// coordinators (AV membership comes from the Sheet), editors, church staff or any member.
	'teams.lead': ['admin', 'creative:lead', 'youth:lead', 'worship:lead'],
	// teams.manage (slice 8): add, rename, retire and bring back a team. The hub's own leaders
	// only; a team's own leader never holds it.
	'teams.manage': ['admin', 'coordinator']
};
const ALL: AnyRole[] = [
	'volunteer',
	'coordinator',
	'admin',
	'editor',
	'viewer',
	'av:member',
	'worship:member',
	'worship:lead',
	'creative:member',
	'creative:lead',
	'youth:member',
	'youth:lead'
];

// The two rows asked with the team they are about: a team lead is asked for their own team.
const teamAsked = (role: AnyRole, cap: Capability) =>
	(cap === 'jobs.manage' || cap === 'team.news') && String(role).endsWith(':lead')
		? String(role).split(':')[0]
		: undefined;

describe('can', () => {
	it('has a test row for every capability', () => {
		expect([...CAPABILITY_NAMES].sort()).toEqual(Object.keys(EXPECTED).sort());
	});
	for (const cap of Object.keys(EXPECTED) as Capability[]) {
		it(`${cap}: only ${EXPECTED[cap].join(', ')}`, () => {
			for (const role of ALL)
				expect(can([role], cap, teamAsked(role, cap)), `${role} ${cap}`).toBe(
					EXPECTED[cap].includes(role)
				);
		});
	}
	it('the old team grants are in no row: a list that still carries one reaches what its team role does', () => {
		const pairs = [
			['worship', 'worship:member'],
			['worshipLead', 'worship:lead'],
			['creativeLead', 'creative:lead'],
			['youthCreator', 'youth:member'],
			['youthApprover', 'youth:lead']
		] as const;
		for (const [old, team] of pairs)
			for (const cap of CAPABILITY_NAMES) {
				expect(CAPABILITIES[cap] as readonly string[], `${cap} lists ${old}`).not.toContain(old);
				// A raw youth string never brings the youth team role back (the Youth setting drops it).
				const youth = team.startsWith('youth:');
				expect(can([old], cap), `${old} ${cap}`).toBe(youth ? false : can([team], cap));
			}
	});
	it('withTeamRoles adds worship and Creative team roles for old strings, never youth ones', () => {
		const out = withTeamRoles(['guest', 'youthCreator', 'youthApprover', 'worshipLead']);
		expect(out).toContain('worship:lead');
		expect(out.filter((r) => String(r).startsWith('youth:'))).toEqual([]);
	});
	it('only Editor and Church staff can still be given as grants', () => {
		expect(
			[
				'editor',
				'viewer',
				'worship',
				'worshipLead',
				'creativeLead',
				'youthCreator',
				'youthApprover',
				'boss'
			].filter(isGivableGrant)
		).toEqual(['editor', 'viewer']);
	});
	it('a volunteer who is also an editor gets both', () => {
		const roles = rolesOf('volunteer', ['editor']);
		expect(can(roles, 'guides.edit')).toBe(true);
		expect(can(roles, 'rota.edit')).toBe(false);
		expect(can(roles, 'guides.read')).toBe(true);
	});
	it('grants never take away: a leader made church staff can still edit the rota', () => {
		expect(can(rolesOf('coordinator', ['viewer']), 'rota.edit')).toBe(true);
	});
	it('nobody signed in can do nothing, even with a stray grant', () => {
		expect(rolesOf(null, ['editor'])).toEqual([]);
		expect(can(null, 'guides.read')).toBe(false);
		expect(can([], 'guides.read')).toBe(false);
	});
	it('ignores unknown grant values and repeats', () => {
		expect(rolesOf('volunteer', ['editor', 'editor', 'boss' as never])).toEqual([
			'volunteer',
			'editor'
		]);
	});
	it('labels the strongest role', () => {
		expect(roleLabel(['volunteer'])).toBe('Team member');
		expect(roleLabel(['volunteer', 'viewer'])).toBe('Church staff');
		expect(roleLabel(['volunteer', 'editor', 'viewer'])).toBe('Editor');
		expect(roleLabel(['coordinator', 'editor'])).toBe('AV leader');
		expect(roleLabel(['admin'])).toBe('Admin');
		expect(roleLabel(['guest', 'youth:member'])).toBe('Youth social member');
		expect(roleLabel(['guest', 'youth:member', 'youth:lead'])).toBe('Youth social leader');
	});
	it('the youth grants open nothing beyond the youth board, the youth list editor, For you and tours', () => {
		for (const role of ['youth:member', 'youth:lead'] as AnyRole[])
			for (const cap of CAPABILITY_NAMES) {
				const allowed =
					cap === 'social.youth.make' ||
					cap === 'notices.read' ||
					cap === 'tours.use' ||
					(role === 'youth:lead' &&
						(cap === 'social.youth.approve' ||
							cap === 'social.youth.oversee' ||
							cap === 'admin.enter' ||
							cap === 'teams.lead'));
				expect(can([role], cap), `${role} ${cap}`).toBe(allowed);
			}
	});
	it('the youth capability matrix: who makes, who approves', () => {
		const rows: [AnyRole[], boolean, boolean][] = [
			[['guest', 'youth:member'], true, false],
			[['guest', 'youth:lead'], true, true],
			[['volunteer', 'creative:lead'], false, false],
			[['volunteer'], false, false],
			[['coordinator'], true, false],
			[['admin'], true, true],
			[['guest', 'worship:member'], false, false],
			[['guest', 'viewer'], false, false]
		];
		for (const [roles, make, approve] of rows) {
			expect(can(roles, 'social.youth.make'), roles.join()).toBe(make);
			expect(can(roles, 'social.youth.approve'), roles.join()).toBe(approve);
		}
	});
});

describe('guardCan and requireCan', () => {
	const url = new URL('https://hub.example/admin/wiki?x=1');
	const locals = (role: App.Locals['role'], roles: AnyRole[] = role ? [role] : []): App.Locals => ({
		user: role ? { id: 'u1', email: 'sam@example.com', name: 'Sam' } : null,
		rota: role ? 'Sam' : null,
		role,
		roles,
		shared: false,
		onRota: role === 'volunteer'
	});
	it('sends someone signed out to sign in, keeping where they were going', () => {
		expect(guardCan({ role: null }, 'guides.edit', url)).toEqual({
			ok: false,
			status: 303,
			location: '/sign-in?next=%2Fadmin%2Fwiki%3Fx%3D1'
		});
		try {
			requireCan(locals(null), 'guides.edit', url);
			expect.unreachable();
		} catch (e) {
			expect(isRedirect(e)).toBe(true);
		}
	});
	it('gives a signed-in person without the capability a 403', () => {
		try {
			requireCan(locals('volunteer'), 'guides.edit', url);
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(403);
		}
	});
	it('lets an editor through to the guides but not the rota', () => {
		const ed = locals('volunteer', ['volunteer', 'editor']);
		expect(requireCan(ed, 'guides.edit', url).myRoles).toEqual(['volunteer', 'editor']);
		expect(() => requireCan(ed, 'rota.read', url)).toThrow();
	});
});

describe('the leaders area sub-navigation', () => {
	const hrefs = (roles: AnyRole[]) => adminPagesFor(roles).map((p) => p.href);
	it('shows an editor only learning paths, courses, checklists, team news, guides, pictures and public pages', () => {
		expect(hrefs(['volunteer', 'editor'])).toEqual([
			'/admin/all',
			'/admin/first-sunday',
			'/admin/paths',
			'/admin/courses',
			'/admin/courses/review',
			'/admin/checklists',
			'/admin/news',
			'/admin/wiki',
			'/admin/media',
			'/admin/pages',
			'/admin/content',
			'/admin/content/links',
			'/admin/content/terms',
			'/admin/content/verses',
			'/admin/content/settings',
			'/admin/content/order',
			'/admin/content/jobs',
			'/admin/content/note',
			'/admin/content/invites'
		]);
	});
	it('puts the leaders note behind news.edit and the invitations behind pages.edit, on the page and in the nav', () => {
		const locals = (roles: AnyRole[]): App.Locals => ({
			user: { id: 'u1', email: 'sam@example.com', name: 'Sam' },
			rota: 'Sam',
			role: 'volunteer',
			roles,
			shared: false,
			onRota: true
		});
		const url = new URL('https://hub.example/admin/content');
		const need = {
			'/admin/content/note': 'news.edit',
			'/admin/content/invites': 'pages.edit'
		} as const;
		for (const [href, cap] of Object.entries(need)) {
			const entry = adminPagesFor(['admin', 'coordinator', 'editor', 'volunteer']).find(
				(p) => p.href === href
			);
			expect(entry?.cap, href).toBe(cap);
			for (const roles of [
				['volunteer'],
				['volunteer', 'worship'],
				['volunteer', 'viewer']
			] as AnyRole[][]) {
				expect(hrefs(roles), `${href} for ${roles}`).not.toContain(href);
				expect(() => requireCan(locals(roles), cap, url), `${href} for ${roles}`).toThrow();
			}
			for (const roles of [
				['volunteer', 'editor'],
				['volunteer', 'coordinator']
			] as AnyRole[][]) {
				expect(hrefs(roles), `${href} for ${roles}`).toContain(href);
				expect(requireCan(locals(roles), cap, url).myRoles).toEqual(roles);
			}
		}
	});
	it('shows church staff only the church overview and the report (the files and clips are on the overview)', () => {
		const staff = ['/admin/all', '/admin/staff', '/admin/report'];
		expect(hrefs(['volunteer', 'viewer'])).toEqual(staff);
		expect(hrefs(['guest', 'viewer'])).toEqual(staff);
	});
	// The page joined Your team and Teams (2026-12-19); its Roles part stays with admins.
	it('shows Roles and teams to whoever has a part of it, and the Roles part to admins only', () => {
		for (const roles of [['admin'], ['coordinator'], ['guest', 'creative:lead']] as AnyRole[][])
			expect(hrefs(roles), roles.join()).toContain('/admin/people/roles');
		expect(hrefs(['editor'])).not.toContain('/admin/people/roles');
		expect(can(['coordinator'], 'roles.manage')).toBe(false);
		expect(can(['admin'], 'roles.manage')).toBe(true);
	});
	it('shows a volunteer nothing', () => {
		expect(hrefs(['volunteer'])).toEqual([]);
	});
	it('gives church staff two destinations in the sidebar and no empty one', () => {
		const groups = adminGroupsFor(['guest', 'viewer']);
		expect(groups.map((g) => [g.label, g.href])).toEqual([
			['Today', '/admin/staff'],
			['Insights', '/admin/report']
		]);
		for (const g of groups) expect(g.tabs.length).toBeGreaterThan(0);
	});
});

describe('role_grants', () => {
	let db: ReturnType<typeof memoryD1>;
	beforeEach(() => {
		db = memoryD1();
	});
	const sam = { rota: 'Sam', email: 'sam@example.com' };

	it('grants by rota name, matched without case, and records who and when', async () => {
		const r = await grantRole(db, { subject: ' SAM ', kind: 'rota', role: 'editor' }, 'Jordan');
		expect(r.ok && r.grant).toMatchObject({ subject: 'sam', role: 'editor', grantedBy: 'Jordan' });
		expect(await grantsFor(db, sam)).toEqual(['editor']);
		expect(await grantsFor(db, { rota: 'Pat', email: 'pat@example.com' })).toEqual([]);
		const log = db.raw.prepare(`SELECT who, action FROM audit`).all();
		expect(log).toEqual([{ who: 'Jordan', action: 'role.grant' }]);
	});
	it('grants by email too', async () => {
		await grantRole(db, { subject: 'Sam@Example.com', kind: 'email', role: 'viewer' }, 'Jordan');
		expect(await grantsFor(db, sam)).toEqual(['viewer']);
	});
	it('refuses a second live grant of the same role, and unknown roles', async () => {
		await grantRole(db, { subject: 'Sam', kind: 'rota', role: 'editor' }, 'Jordan');
		expect(await grantRole(db, { subject: 'sam', kind: 'rota', role: 'editor' }, 'Pat')).toEqual({
			ok: false,
			reason: 'exists'
		});
		expect(await grantRole(db, { subject: 'sam', kind: 'rota', role: 'admin' }, 'Pat')).toEqual({
			ok: false,
			reason: 'bad-role'
		});
		expect(await grantRole(db, { subject: '  ', kind: 'rota', role: 'viewer' }, 'Pat')).toEqual({
			ok: false,
			reason: 'bad-subject'
		});
	});
	it('revoking keeps the row as history and allows a fresh grant later', async () => {
		const r = await grantRole(db, { subject: 'Sam', kind: 'rota', role: 'editor' }, 'Jordan');
		const id = r.ok ? r.grant.id : 0;
		expect(await revokeGrant(db, id, 'Pat')).toBe(true);
		expect(await revokeGrant(db, id, 'Pat')).toBe(false);
		expect(await grantsFor(db, sam)).toEqual([]);
		const again = await grantRole(db, { subject: 'Sam', kind: 'rota', role: 'editor' }, 'Jordan');
		expect(again.ok).toBe(true);
		const all = await listGrants(db);
		expect(all).toHaveLength(2);
		expect(all[0].revokedAt).toBeNull(); // live first
		expect(all[1]).toMatchObject({ revokedBy: 'Pat' });
	});
});
