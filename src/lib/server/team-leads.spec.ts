// Per-team leaders (docs/CREATIVE-SPLIT-PLAN.md step 1): av:lead from Setup C10, creative:lead from
// Roles, admins lead every team; the scoped capabilities per team; requireLead's plain 404; the
// Leaders desks (tabs, Needs you rows, the stored choice); a Creative-only lead reaching no AV
// leader page or Sheet write, and an AV-only lead no Creative desk; one Leaders chat room per team.
// Over the real migrations (node:sqlite). Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import {
	AV_LEAD,
	CAPABILITIES,
	CAPABILITY_NAMES,
	LEADER_TEAMS,
	can,
	leadTeamsOf,
	mayLead,
	rolesOf,
	withTeamRoles,
	type AnyRole,
	type Capability
} from '#lib/capabilities.js';
import { forDesk, QUEUE_DESK, type QueueKey } from '#lib/admin-queue.js';
import {
	adminGroupsFor,
	adminPages,
	currentLeadTeam,
	flagsWithDesk,
	leadDeskLanding,
	mayOpenPage
} from '#lib/admin-nav.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { leadersRoomId, leadersRoomTeam, LEADERS_ROOM, roomLabel } from '#lib/chat.js';
import { accessFor } from './access';
import { requireCan, requireLead } from './guards';
import { memoryD1 } from './d1-sqlite.testutil';
import { getNavLead, leadDeskFor, setNavLead } from './nav-lead';
import { enquiryTeams } from './enquiries';
import { enquiriesFor, eventDesk } from './creative-desk';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';
import { accessForRoom, listRooms, type ChatViewer } from './chat';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const avToday = await import('../../routes/(admin)/admin/+page.server.js');
const creativeToday = await import('../../routes/(admin)/admin/creative/+page.server.js');

// The scoped rows (`lead`), written out so a change to CAPABILITIES has to change this too.
const SCOPED: Capability[] = [
	'rota.read',
	'mail.problems',
	'rota.edit',
	'roster.edit',
	'enquiries.read',
	'health.read',
	'training.edit',
	'learning.assign',
	'newcomers.manage',
	'minors.read',
	'rota.draft',
	'thanks.give',
	// Approving a swap is the desk of the swapped jobs' team (step 2): swaps.ts, swapTeamOf.
	'swaps.approve',
	// Renamed in slice 4 of docs/TEAMS-AS-DATA-AUDIT.md (was jobs.av, jobs.creative, jobs.worship):
	// asked with the team the job list is about.
	'jobs.manage'
];
// The hub-wide rows every team lead keeps (`leader`, answer 15).
const HUB_WIDE: Capability[] = [
	'services.read',
	'services.edit',
	'guides.edit',
	'guides.publish',
	'pages.edit',
	'pages.publish',
	'media.upload',
	'glossary.edit',
	'verses.edit',
	'feedback.triage',
	'tours.counts'
];

const avLead: AnyRole[] = rolesOf('coordinator');
const creativeLead: AnyRole[] = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const bothLead: AnyRole[] = rolesOf('coordinator', [], ['creative:lead']);
const admin: AnyRole[] = rolesOf('admin');
const volunteer: AnyRole[] = rolesOf('volunteer', [], ['av:member']);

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
	onRota: roles.includes('volunteer') || roles.includes('coordinator')
});

const url = (path: string) => new URL(`https://hub.example${path}`);
async function outcome(p: () => unknown): Promise<number | string> {
	try {
		await p();
		return 'ok';
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, l: App.Locals, path: string, extra: Record<string, unknown> = {}) =>
	fn({ url: url(path), locals: l, depends: () => {}, setHeaders: () => {}, ...extra });

beforeEach(() => {
	env.DB = memoryD1();
});

describe('who leads which team', () => {
	it('Setup C10 makes an AV lead; Roles makes a Creative lead; an admin leads every team', () => {
		const c10 = accessFor({
			email: 'sam@example.org',
			person: { rota: 'Sam Lee', email: 'sam@example.org', status: 'On rota' },
			coordinatorsText: 'Sam Lee',
			adminEmailsText: '',
			grants: []
		})!;
		// Derived, never stored: the base role carries it (withTeamRoles).
		expect(withTeamRoles(c10.roles)).toContain(AV_LEAD);
		expect(leadTeamsOf(c10.roles)).toEqual(['av']);
		expect(leadTeamsOf(creativeLead)).toEqual(['creative']);
		expect(leadTeamsOf(bothLead)).toEqual(['av', 'creative']);
		expect(leadTeamsOf(admin)).toEqual([...LEADER_TEAMS]);
		expect(leadTeamsOf(volunteer)).toEqual([]);
		expect(leadTeamsOf(rolesOf('guest', ['editor']))).toEqual([]);
	});

	it('a guardian looking at a child leads nothing', () => {
		expect(mayLead([...avLead, 'acting'], 'av')).toBe(false);
	});

	it('the scoped rows name `lead` and no role name; the hub-wide rows name `leader`', () => {
		const lead = CAPABILITY_NAMES.filter((c) =>
			(CAPABILITIES[c] as readonly string[]).includes('lead')
		);
		const leader = CAPABILITY_NAMES.filter((c) =>
			(CAPABILITIES[c] as readonly string[]).includes('leader')
		);
		// team.news (was worship.news and creative.news) is a `lead` row that also names coordinator and
		// editor, as those two always did, so it is not a scoped-only row: it has its own test below.
		expect(lead.filter((c) => c !== 'team.news').sort()).toEqual([...SCOPED].sort());
		expect(leader.sort()).toEqual([...HUB_WIDE].sort());
		for (const c of SCOPED)
			expect(CAPABILITIES[c] as readonly string[], c).not.toContain('coordinator');
	});

	// One row per scoped capability per team.
	for (const cap of SCOPED)
		for (const team of LEADER_TEAMS)
			it(`${cap} for ${team}: that team's leads and admins only`, () => {
				expect(can(admin, cap, team), 'admin').toBe(true);
				expect(can(avLead, cap, team), 'AV lead').toBe(team === 'av');
				expect(can(creativeLead, cap, team), 'Creative lead').toBe(team === 'creative');
				expect(can(bothLead, cap, team), 'both').toBe(true);
				expect(can(volunteer, cap, team), 'volunteer').toBe(false);
				// No team named: the AV desk (every page built before per-team leaders).
				expect(can(creativeLead, cap), 'Creative lead, no team').toBe(false);
				expect(can(avLead, cap), 'AV lead, no team').toBe(true);
			});

	it('no current AV leader loses a capability: a coordinator reaches every row it did', () => {
		// Every row that named coordinator before step 1 names it, `lead` or `leader` now.
		for (const cap of CAPABILITY_NAMES) {
			const row = CAPABILITIES[cap] as readonly string[];
			if (row.includes('lead') || row.includes('leader') || row.includes('coordinator'))
				expect(can(avLead, cap), cap).toBe(true);
		}
	});

	it('a Creative lead gains the hub-wide pages and nothing of the AV rota, roster, training, Sheet or under-18s', () => {
		for (const c of HUB_WIDE) expect(can(creativeLead, c), c).toBe(true);
		for (const c of [
			...SCOPED,
			'setup.edit',
			'swaps.approve',
			'minors.manage',
			'guardians.manage',
			'safeguarding.manage',
			'settings.edit',
			'roles.manage',
			'live.call'
		] as Capability[])
			expect(can(creativeLead, c), c).toBe(false);
	});
});

describe('requireLead', () => {
	it('a lead of another team gets the same plain 404 as anyone else', async () => {
		const p = url('/admin/creative');
		expect(await outcome(() => requireLead(locals(avLead), 'creative', p))).toBe(404);
		expect(await outcome(() => requireLead(locals(volunteer), 'creative', p))).toBe(404);
		expect(await outcome(() => requireLead(locals(creativeLead), 'av', p))).toBe(404);
		expect(await outcome(() => requireLead(locals(creativeLead), 'creative', p))).toBe('ok');
		expect(await outcome(() => requireLead(locals(admin), 'creative', p))).toBe('ok');
		expect(await outcome(() => requireLead(locals(admin), 'av', p, 'rota.edit'))).toBe('ok');
	});
});

describe('a Creative-only lead and the AV desk', () => {
	const avPages = adminPages.filter(
		(p) => p.teams?.includes('av') && !p.teams.includes('creative')
	);

	it('every AV leader page refuses them exactly as it refuses a volunteer', async () => {
		expect(avPages.length).toBeGreaterThan(14);
		for (const p of avPages) {
			expect(mayOpenPage(p, creativeLead, 'creative'), p.href).toBe(false);
			expect(can(creativeLead, p.cap), p.href).toBe(can(volunteer, p.cap));
			const theirs = await outcome(() => requireCan(locals(creativeLead), p.cap, url(p.href)));
			const anyone = await outcome(() => requireCan(locals(volunteer), p.cap, url(p.href)));
			expect(theirs, p.href).toBe(anyone);
		}
	});

	it('the one queue opens for them, and the old Creative address forwards to it', async () => {
		expect(await outcome(() => call(avToday.load, locals(creativeLead), '/admin'))).toBe('ok');
		expect(
			await outcome(() => call(creativeToday.load, locals(creativeLead), '/admin/creative'))
		).toBe('redirect /admin');
	});

	it('cannot write the Sheet for AV things (offers, gaps, swaps on the AV Today)', async () => {
		for (const name of ['acceptOffer', 'approveSwap', 'askCover', 'fillGap'] as const) {
			const action = (avToday.actions as Record<string, unknown>)[name];
			if (!action) continue;
			const request = new Request(url('/admin'), { method: 'POST', body: new FormData() });
			const r = await outcome(() => call(action, locals(creativeLead), '/admin', { request }));
			expect(r, name).toBe(403);
		}
		for (const c of ['rota.edit', 'roster.edit', 'setup.edit', 'swaps.approve'] as Capability[])
			expect(can(creativeLead, c), c).toBe(false);
	});

	it('their Today opens, with Creative rows only', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS }, 'test', 'Pat');
		const data = await call(avToday.load, locals(creativeLead, 'Robin Ash'), '/admin');
		// The AV half holds nothing of AV's; the Creative half holds Creative rows alone.
		expect([data.weeks, data.enquiries]).toEqual([[], []]);
		expect(Array.isArray(data.creative.items)).toBe(true);
		for (const i of data.creative.items as { key: QueueKey }[]) {
			const desk = QUEUE_DESK[i.key];
			expect(!desk || desk.includes('creative'), `${i.key}`).toBe(true);
		}
	});
});

describe('an AV-only lead and the Creative desk', () => {
	it('the old Creative address forwards, and its actions are a plain 404', async () => {
		expect(await outcome(() => call(creativeToday.load, locals(avLead), '/admin/creative'))).toBe(
			'redirect /admin'
		);
		const request = new Request(url('/admin/creative'), { method: 'POST', body: new FormData() });
		expect(
			await outcome(() =>
				call(creativeToday.actions.enquiryDone, locals(avLead), '/admin/creative', { request })
			)
		).toBe(404);
	});

	it('sees no Creative tab and no Creative Needs you rows', () => {
		const tabs = adminGroupsFor(avLead, { team: 'av' }).flatMap((g) => g.tabs.map((t) => t.href));
		expect(tabs).toContain('/admin');
		expect(tabs).not.toContain('/admin/creative');
		const keys = Object.keys(QUEUE_DESK) as QueueKey[];
		const rows = forDesk(
			keys.map((key) => ({ key })),
			'av'
		).map((r) => r.key);
		expect(rows).not.toContain('shoots');
		expect(rows).not.toContain('clips');
		expect(rows).toContain('cant');
	});
});

describe('Leaders desks', () => {
	it('the Creative desk shows no AV tab; a hub-wide page shows on both', () => {
		const creative = adminGroupsFor(admin, { team: 'creative' }).flatMap((g) =>
			g.tabs.map((t) => t.href)
		);
		expect(creative).toContain('/admin');
		expect(creative).toContain('/admin/content');
		for (const h of ['/admin/roster', '/admin/training']) expect(creative, h).not.toContain(h);
		const av = adminGroupsFor(admin, { team: 'av' }).flatMap((g) => g.tabs.map((t) => t.href));
		expect(av).toContain('/admin/content');
	});

	it('the desk follows a page of one team, else the stored choice, else the first team led', () => {
		expect(currentLeadTeam('/admin/checklists/sound', ['av', 'creative'], 'creative')).toBe('av');
		expect(currentLeadTeam('/admin/creative/health', ['av', 'creative'], 'av')).toBe('creative');
		expect(currentLeadTeam('/admin/content', ['av', 'creative'], 'creative')).toBe('creative');
		expect(currentLeadTeam('/admin/content', ['av', 'creative'], null)).toBe('av');
		expect(currentLeadTeam('/admin/content', ['creative'], 'av')).toBe('creative');
		expect(currentLeadTeam('/admin/content', [], null)).toBeUndefined();
		expect(flagsWithDesk(creativeLead, '/admin/content', {}).team).toBe('creative');
		expect(leadDeskLanding('av')).toBe('/admin');
		expect(leadDeskLanding('creative')).toBe('/admin');
	});

	it('the choice is stored per person in D1, only for a team they lead', async () => {
		const who = { roles: admin, person: 'Pat Kim' };
		expect(await leadDeskFor(env.DB, who)).toBe('av');
		expect(await setNavLead(env.DB, who, 'creative')).toBe(true);
		expect(await getNavLead(env.DB, 'Pat Kim')).toBe('creative');
		expect(await leadDeskFor(env.DB, who)).toBe('creative');
		expect(await setNavLead(env.DB, { roles: avLead, person: 'Sam Lee' }, 'creative')).toBe(false);
		expect(await setNavLead(env.DB, who, 'youth')).toBe(false);
		expect(await getNavLead(env.DB, 'Sam Lee')).toBeNull();
		// One team led: no switch, no read.
		expect(await leadDeskFor(env.DB, { roles: creativeLead, person: 'Robin Ash' })).toBe(
			'creative'
		);
	});

	it('enquiries go to a desk by the jobs picked; "Not sure yet" to both', () => {
		expect(enquiryTeams({ job: 'photo' })).toEqual(['creative']);
		expect(enquiryTeams({ job: 'sound', jobs: ['sound', 'video'] })).toEqual(['av', 'creative']);
		expect(enquiryTeams({ job: 'cam' })).toEqual(['av']);
		expect(enquiryTeams({ job: 'any' })).toEqual(['av', 'creative']);
		const list = [
			{ job: 'photo' as const, jobs: ['photo' as const] },
			{ job: 'sound' as const, jobs: ['sound' as const] },
			{ job: 'any' as const, jobs: ['any' as const] }
		];
		expect(enquiriesFor(list, 'av').map((e) => e.job)).toEqual(['sound', 'any']);
		expect(enquiriesFor(list, 'creative').map((e) => e.job)).toEqual(['photo', 'any']);
		expect(eventDesk('creative')).toBe('creative');
		expect(eventDesk('worship')).toBe('av');
	});
});

describe('one Leaders chat room per team', () => {
	const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
	const sam = v('Sam Lee', avLead);
	const robin = v('Robin Ash', creativeLead);
	const nat = v('Pat Kim', admin);
	const casey = v('Casey Fox', rolesOf('volunteer', [], ['creative:member']));
	const CREATIVE = leadersRoomId('creative');

	beforeEach(async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Pat');
	});

	it("AV's room keeps the old id and its history; Creative's is new", () => {
		expect(leadersRoomId('av')).toBe(LEADERS_ROOM);
		expect(CREATIVE).toBe('leaders:creative');
		expect(leadersRoomTeam('leaders:creative')).toBe('creative');
		expect(leadersRoomTeam('leaders:youth')).toBeNull();
		expect(roomLabel({ kind: 'leaders', team: null, title: '', id: CREATIVE })).toBe(
			'Creative leaders'
		);
		expect(roomLabel({ kind: 'leaders', team: null, title: '', id: LEADERS_ROOM })).toBe(
			'AV leaders'
		);
	});

	it('each team leads its own room; admins are in both; members are in neither', async () => {
		expect((await accessForRoom(env.DB, sam, LEADERS_ROOM)).ok).toBe(true);
		expect(await accessForRoom(env.DB, sam, CREATIVE)).toEqual({ ok: false, reason: 'forbidden' });
		expect((await accessForRoom(env.DB, robin, CREATIVE)).ok).toBe(true);
		expect(await accessForRoom(env.DB, robin, LEADERS_ROOM)).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		expect((await accessForRoom(env.DB, nat, LEADERS_ROOM)).ok).toBe(true);
		expect((await accessForRoom(env.DB, nat, CREATIVE)).ok).toBe(true);
		expect((await accessForRoom(env.DB, casey, CREATIVE)).ok).toBe(false);
		const ids = (await listRooms(env.DB, robin))?.rooms.map((r) => r.id) ?? [];
		expect(ids).toContain(CREATIVE);
		expect(ids).not.toContain(LEADERS_ROOM);
	});

	it('an under-18 never gets in, whatever they lead', async () => {
		await saveHubSettings(
			env.DB,
			{ ...HUB_SETTINGS_DEFAULTS, teamChat: true, chatMinors: true },
			'test',
			'Pat'
		);
		(env.DB as unknown as { raw: { prepare(q: string): { run(...a: unknown[]): void } } }).raw
			.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
			.run('Robin Ash', 'robin@example.test');
		expect((await markMinor(env.DB, 'Robin Ash', '2031-01', 'Pat')).ok).toBe(true);
		expect((await accessForRoom(env.DB, robin, CREATIVE)).ok).toBe(false);
	});
});

describe('team.news (slice 4: was worship.news and creative.news)', () => {
	it('a team lead writes their own team news, coordinators, editors and admins any', () => {
		expect(can(['creative:lead'], 'team.news', 'creative')).toBe(true);
		expect(can(['creative:lead'], 'team.news', 'worship')).toBe(false);
		expect(can(['worship:lead'], 'team.news', 'worship')).toBe(true);
		expect(can(['worship:lead'], 'team.news', 'creative')).toBe(false);
		for (const r of ['coordinator', 'admin', 'editor'] as const)
			for (const t of ['av', 'creative', 'worship']) expect(can([r], 'team.news', t), r).toBe(true);
		expect(can(['volunteer'], 'team.news', 'creative')).toBe(false);
	});
});
