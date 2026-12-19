// Teams model (docs/TEAMS-PLAN.md step 1): the "no loss, no surprise gain" proof for the old
// grants, and the pure rules for who is on which team.
import { describe, expect, it } from 'vitest';
import { FROZEN_CAPABILITIES } from './capabilities.frozen.testutil';
import {
	CAPABILITIES,
	CAPABILITY_NAMES,
	GRANT_ROLES,
	can,
	rolesOf,
	roleLabel,
	type AnyRole,
	type GrantRole
} from './capabilities';
import { accessFor } from './server/access';
import {
	TEAM_ROLES,
	derivedFrom,
	derivedSince,
	isValidMembership,
	leadTeamsOf,
	mayManageTeamMember,
	parseTeamRole,
	teamRole,
	teamRoleOf,
	teamRolesFor,
	teamsFor,
	type TeamsInput
} from './teams';

const BASES: AnyRole[][] = [['guest'], ['volunteer'], ['coordinator'], ['admin']];
const OLD_GRANT_STRINGS = [
	'worship',
	'worshipLead',
	'creativeLead',
	'youthCreator',
	'youthApprover'
];

// The access a person gets through accessFor for one base role and one old grant: the grant is
// translated to its team role (the fallback that stays one release). `guest` is someone off the
// Roster, in by the grant alone.
function accessWith(base: 'guest' | 'volunteer' | 'coordinator' | 'admin', grant: GrantRole) {
	const email = 'sam@example.com';
	return accessFor({
		email,
		person: base === 'guest' ? null : { rota: 'Sam', email, status: 'On rota' },
		coordinatorsText: base === 'coordinator' ? 'Sam' : '',
		adminEmailsText: base === 'admin' ? email : '',
		grants: [grant],
		youthOn: true
	})!;
}
// Step 7 (docs/TEAMS-PLAN.md) narrowed these rows on purpose: a plain volunteer no longer holds
// them (Creative members, the Creative leader, coordinators and admins do). The frozen copy stays
// as it was; for these capabilities the "before" simply drops the bare volunteer base.
const NARROWED_BY_STEP7: readonly string[] = ['social.read', 'shoots.read'];
// Slice 5 of docs/TEAM-AUDIENCES-PLAN.md added three capabilities after the copy was frozen. Their
// "before" is what opened the same thing then: the team area's volunteers ticked checklists, the
// worship.news holders opened the news editor, and only news.edit holders wrote Creative news.
const NEW_SINCE_FROZEN: Record<string, readonly string[]> = {
	// Slice 8: a new power (add and retire a team), held by the hub's own leaders only.
	'teams.manage': ['coordinator', 'admin'],
	// Slice 4 renames, read with no team named (a bare ask is AV's, so the old jobs.av and the old
	// news rows are the ones a bare ask can match).
	'jobs.manage': ['coordinator', 'admin'],
	'team.news': ['coordinator', 'admin', 'editor'],
	// Shared services and places (2026-12-14, flexible services step 1): every team's leaders.
	'services.read': [
		'coordinator',
		'admin',
		'pastor',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:lead'
	],
	// The service page (2026-12-14, docs/SERVICE-PAGE-PLAN.md): the page for every team, so every team member and the pastor.
	'service.read': [
		'volunteer',
		'coordinator',
		'admin',
		'pastor',
		'av:member',
		'worship',
		'worshipLead',
		'worship:member',
		'worship:lead',
		'creative',
		'creativeLead',
		'creative:member',
		'creative:lead'
	],
	'jobs.av': ['coordinator', 'admin'],
	'jobs.creative': ['admin', 'creativeLead', 'creative:lead'],
	'jobs.worship': ['admin', 'worshipLead', 'worship:lead'],
	'services.edit': [
		'coordinator',
		'admin',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:lead'
	],
	// The Pastor role (2026-12-10): every team's events, read only. No old grant held it.
	'events.view.all': ['coordinator', 'admin', 'pastor'],
	// The worship band rota (2026-12-09): new, the worship team and the Creative lead read it; the
	// worship leader runs it.
	'band.read': [
		'worship',
		'worshipLead',
		'worship:member',
		'worship:lead',
		'coordinator',
		'admin',
		'creative:lead',
		'creativeLead'
	],
	// The music on a service (2026-12-19): new, the worship team, the leaders and the pastors.
	'music.read': [
		'worship',
		'worshipLead',
		'worship:member',
		'worship:lead',
		'coordinator',
		'admin',
		'pastor'
	],
	'band.manage': ['worshipLead', 'worship:lead', 'admin'],
	'band.people': ['worshipLead', 'worship:lead', 'admin'],
	'band.enquiries': ['worshipLead', 'worship:lead', 'admin'],
	'choir.manage': ['worshipLead', 'worship:lead', 'admin'],
	'checklists.use': ['volunteer', 'coordinator', 'admin'],
	'news.write': ['worshipLead', 'worship:lead', 'coordinator', 'admin', 'editor'],
	'creative.news': ['coordinator', 'admin', 'editor'],
	'learning.assign': ['coordinator', 'admin'],
	'emails.manage': ['coordinator', 'admin'],
	'mail.problems': ['coordinator', 'admin'],
	'settings.safeguarding': ['coordinator', 'admin'],
	// Sunday prep (2026-12-04): new, so nothing is gained: the same people the Creative team and
	// the leaders already were, plus volunteers for the read views.
	'prep.read': [
		'volunteer',
		'coordinator',
		'admin',
		'creative:member',
		'creative:lead',
		'creativeLead'
	],
	'prep.manage': ['coordinator', 'admin', 'creative:lead', 'creativeLead'],
	// Flow audit package 7 (2026-12-11): the Creative team makes the loop slides, so its members and
	// leads (an off-rota lead included, through the old creativeLead grant) may open the player too.
	'loop.view': [
		'volunteer',
		'coordinator',
		'admin',
		'creative:member',
		'creative:lead',
		'creativeLead'
	],
	'loop.manage': ['coordinator', 'admin', 'creative:lead', 'creativeLead'],
	// The brand kit and galleries (2026-12-04): nothing opened them before.
	'brand.read': ['coordinator', 'admin', 'editor', 'viewer'],
	'brand.edit': ['coordinator', 'admin'],
	'galleries.read': ['volunteer', 'coordinator', 'admin', 'editor', 'viewer'],
	'galleries.manage': ['coordinator', 'admin'],
	// Video review (2026-12-04): the shoots.read set watches and comments, the social.manage set decides.
	'reviews.read': ['creativeLead', 'creative:member', 'creative:lead', 'coordinator', 'admin'],
	'reviews.approve': ['creativeLead', 'creative:lead', 'coordinator', 'admin'],
	// Stream report (2026-12-04): leaders only, new, nothing opened it before.
	'stream.read': ['coordinator', 'admin'],
	'stream.edit': ['coordinator', 'admin'],
	'todos.read': ['volunteer', 'coordinator', 'admin'],
	'todos.manage': ['coordinator', 'admin'],
	// Booth links (2026-12-04): new, nothing opened them before; the AV team's lamps follow the
	// gear list's shape (the base volunteer then, av:member now), the switches are admins'.
	'booth.status': ['volunteer', 'coordinator', 'admin'],
	'integrations.manage': ['admin'],
	'stage.send': ['coordinator', 'admin'],
	// The field cards (2026-12-04): the leaders and the Creative lead edit them, as they post shoots.
	'fieldcards.edit': ['coordinator', 'admin', 'creativeLead', 'creative:lead'],
	// Team chat (docs/CHAT-PLAN.md) is new: nothing opened it before.
	'chat.read': ['volunteer', 'coordinator', 'admin', 'worship:lead', 'worshipLead'],
	'chat.post': ['volunteer', 'coordinator', 'admin', 'worship:lead', 'worshipLead'],
	'chat.react': ['volunteer', 'coordinator', 'admin', 'worship:lead', 'worshipLead'],
	'chat.rooms.manage': [
		'coordinator',
		'admin',
		'creative:lead',
		'worship:lead',
		'creativeLead',
		'worshipLead'
	],
	'chat.moderate': [
		'coordinator',
		'admin',
		'worship:lead',
		'worshipLead',
		'creative:lead',
		'creativeLead'
	],
	'chat.oversee': [
		'coordinator',
		'admin',
		'worship:lead',
		'worshipLead',
		'creative:lead',
		'creativeLead'
	],
	// Voice rooms in chat (2026-12-05): new, nothing opened it before.
	'chat.voice': ['volunteer', 'coordinator', 'admin', 'worship:lead', 'worshipLead'],
	'chat.ai': ['volunteer', 'coordinator', 'admin', 'worship:lead', 'worshipLead'],
	'chat.ai.draft': ['coordinator', 'admin'],
	// Planning Center (2026-12-04): admins only, no old grant reached anything like it.
	'worship.planning': ['admin'],
	// Licensing (2026-12-04): leaders only, no old grant reached anything like it.
	'songs.manage': ['coordinator', 'admin'],
	'licences.manage': ['coordinator', 'admin'],
	// Linked children (2026-12-06): leaders only.
	'guardians.manage': ['coordinator', 'admin'],
	'captions.run': ['coordinator', 'admin'],
	'captions.switch': ['admin'],
	'captions.transcripts': ['coordinator', 'admin'],
	// Safeguarding training dates: a new capability, leaders and admins only.
	'safeguarding.manage': ['coordinator', 'admin'],
	// Flow audit package 1 (2026-12-11, Nathan's yes): three new rows that split what the base role
	// used to open. News and own numbers were the team area's (volunteers); taking a shoot spot was
	// shoots.read plus team.enter. Each now also reaches the Creative and Worship teams off the rota.
	'news.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'worship',
		'worshipLead',
		'worship:member',
		'worship:lead',
		'creativeLead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'insights.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship',
		'worshipLead',
		'worship:member',
		'worship:lead',
		'creativeLead',
		'creative:member',
		'creative:lead'
	],
	'shoots.claim': ['creative:member', 'creative:lead', 'creativeLead', 'coordinator', 'admin']
};
// The one gain slice 5 meant: the Creative lead writes news for the Creative team.
const GAINED_BY_SLICE5: Record<string, readonly string[]> = {
	'news.write': ['creativeLead'],
	'creative.news': ['creativeLead'],
	'brand.read': ['creativeLead'],
	'brand.edit': ['creativeLead'],
	'galleries.manage': ['creativeLead'],
	'galleries.read': ['creativeLead', 'worship', 'worshipLead'],
	// Swaps between Creative rota holders (docs/CREATIVE-SPLIT-PLAN.md step 2).
	'swaps.use': ['creativeLead'],
	// Per-team leaders (docs/CREATIVE-SPLIT-PLAN.md step 1, answer 15): every team lead keeps the
	// hub-wide pages AV leads have (the `leader` rows). Never a rota, roster, training or under-18 read.
	'feedback.triage': ['creativeLead'],
	'glossary.edit': ['creativeLead'],
	'guides.edit': ['creativeLead'],
	'guides.publish': ['creativeLead'],
	'media.upload': ['creativeLead'],
	'pages.edit': ['creativeLead'],
	'pages.publish': ['creativeLead'],
	'tours.counts': ['creativeLead'],
	'verses.edit': ['creativeLead']
};
// 2026-12-09: the worship team (on the Roster or off it) gained chat, the team directory, feedback and
// the library, so it is served as fully as AV and Creative. The frozen copy stays as it was.
const WORSHIP_TEAM_ROLES = ['worship', 'worshipLead', 'worship:member', 'worship:lead'];
const GAINED_BY_WORSHIP: Record<string, readonly string[]> = Object.fromEntries(
	[
		'chat.read',
		'chat.post',
		'chat.react',
		'chat.voice',
		'chat.ai',
		'team.directory',
		'feedback.send',
		'library.read'
	].map((c) => [c, WORSHIP_TEAM_ROLES])
);
const frozenCan = (roles: readonly string[], cap: string) =>
	(NARROWED_BY_STEP7.includes(cap) ? roles.filter((r) => r !== 'volunteer') : roles).some(
		(r) =>
			(FROZEN_CAPABILITIES[cap] ?? NEW_SINCE_FROZEN[cap]).includes(r) ||
			(GAINED_BY_SLICE5[cap] ?? []).includes(r) ||
			(GAINED_BY_WORSHIP[cap] ?? []).includes(r) ||
			(GAINED_BY_FLOW_AUDIT[cap] ?? []).includes(r)
	);
/** The rows slice 5 moved from the base volunteer to the AV team (av:member). */
// Flow audit package 1 (2026-12-11, Nathan's yes): the Creative team off the rota gained chat and the
// directory, and the worship team the media requests, the same as a Roster volunteer has.
const GAINED_BY_FLOW_AUDIT: Record<string, readonly string[]> = {
	...Object.fromEntries(
		['chat.read', 'chat.post', 'chat.react', 'chat.voice', 'chat.ai', 'team.directory'].map((c) => [
			c,
			['creativeLead']
		])
	),
	'requests.send': ['worship', 'worshipLead'],
	// Round 2: to-dos are keyed by person, so both teams off the rota hold them too.
	'todos.read': ['creativeLead', 'worship', 'worshipLead']
};
const AV_TEAM_CAPS: readonly string[] = [
	'gear.read',
	'faults.report',
	'live.follow',
	'swaps.use',
	'checklists.use',
	'booth.status'
];

describe('old grants and their team roles (no loss, no surprise gain)', () => {
	it('no old grant string is in any CAPABILITIES row any more', () => {
		for (const cap of CAPABILITY_NAMES)
			for (const old of OLD_GRANT_STRINGS)
				expect((CAPABILITIES[cap] as readonly string[]).includes(old), `${cap} ${old}`).toBe(false);
	});

	it('the frozen copy of the old rows still names every capability the map has', () => {
		// Slice 4 renamed five (jobs.* to jobs.manage, worship.news and creative.news to team.news).
		const RENAMED = ['jobs.av', 'jobs.creative', 'jobs.worship', 'worship.news', 'creative.news'];
		expect(
			[...Object.keys(FROZEN_CAPABILITIES), ...Object.keys(NEW_SINCE_FROZEN)]
				.filter((c) => !RENAMED.includes(c))
				.sort()
		).toEqual([...CAPABILITY_NAMES].sort());
	});

	for (const grant of GRANT_ROLES) {
		const team = teamRoleOf(grant);
		if (!team) {
			it(`${grant} has no team role and stays a grant`, () => {
				expect(['editor', 'viewer', 'pastor']).toContain(grant);
			});
			continue;
		}
		it(`${grant} reaches, through accessFor, exactly what the old rows gave it, with every base`, () => {
			for (const base of ['guest', 'volunteer', 'coordinator', 'admin'] as const) {
				const access = accessWith(base, grant);
				expect(access.roles, `${base} ${grant}`).toContain(team);
				// The "before": the old string beside the base, against the frozen old rows.
				const beforeRoles = [...(base === 'guest' ? ['guest'] : [base]), grant];
				for (const cap of CAPABILITY_NAMES)
					expect(can(access.roles, cap), `${base} + ${grant} ${cap}`).toBe(
						frozenCan(beforeRoles, cap)
					);
			}
		});
	}

	it('the youth grants open nothing while the Youth account setting is off (team roles are dropped)', () => {
		for (const grant of ['youthCreator', 'youthApprover'] as const) {
			const off = accessFor({
				email: 'sam@example.com',
				person: null,
				coordinatorsText: '',
				adminEmailsText: '',
				grants: [grant],
				youthOn: false
			})!;
			expect(can(off.roles, 'social.youth.make'), grant).toBe(false);
		}
	});

	it('av:member opens exactly the AV rows, creative:member exactly the guest-reach rows', () => {
		for (const base of BASES)
			for (const cap of CAPABILITY_NAMES) {
				// av:member (slice 5): gear, help cards, This Sunday and the live run, swaps, checklists.
				expect(can([...base, 'av:member'], cap), `${base} av:member ${cap}`).toBe(
					can(base, cap) ||
						AV_TEAM_CAPS.includes(cap) ||
						cap === 'galleries.read' ||
						// The service page is every team's (2026-12-14).
						cap === 'service.read'
				);
				// creative:member (teams plan step 5): the Academy, its courses, For you and tours.
				const added = [
					'academy.guest',
					'courses.creative',
					'notices.read',
					'tours.use',
					'social.read',
					'shoots.read',
					'guides.read',
					'brand.read',
					'galleries.read',
					'reviews.read',
					'prep.read',
					// The loop slides the team makes (flow audit package 7, 2026-12-11).
					'loop.view',
					// Swaps between Creative rota holders (step 2 of docs/CREATIVE-SPLIT-PLAN.md).
					'swaps.use',
					// Flow audit package 1 (2026-12-11): the shared team pages that are not AV kit.
					'chat.read',
					'chat.post',
					'chat.react',
					'chat.voice',
					'chat.ai',
					'team.directory',
					'news.read',
					'insights.read',
					'requests.send',
					// Round 2: to-dos are keyed by person.
					'todos.read',
					'shoots.claim',
					// The service page, every team's.
					'service.read'
				].includes(cap);
				expect(can([...base, 'creative:member'], cap), `${base} creative:member ${cap}`).toBe(
					can(base, cap) || added
				);
			}
	});

	it('every team role string that appears in the map is one of the seven', () => {
		expect(TEAM_ROLES).toHaveLength(7);
		expect(TEAM_ROLES).not.toContain('av:lead');
	});

	it('roleLabel names a team role when it is all someone has', () => {
		expect(roleLabel(['guest', 'creative:lead'])).toBe('Creative leader');
		expect(roleLabel(['guest', 'youth:member'])).toBe('Youth social member');
		expect(roleLabel(['volunteer', 'av:member'])).toBe('Team member');
	});
});

describe('team shape', () => {
	it('refuses an AV lead everywhere', () => {
		expect(isValidMembership('av', 'lead')).toBe(false);
		expect(teamRole('av', 'lead')).toBeNull();
		expect(parseTeamRole('av:lead')).toBeNull();
		expect(rolesOf('volunteer', [], ['av:lead' as never])).toEqual(['volunteer']);
		expect(teamRolesFor([{ team: 'av', level: 'lead' }], { youthOn: true })).toEqual(['av:member']);
		expect(
			teamsFor({ ...input(), stored: [{ team: 'av', level: 'lead' }] }).filter(
				(m) => m.team === 'av'
			)
		).toEqual([]);
	});
});

const TODAY = '2026-12-02';
const slots = (over: Record<string, string> = {}) =>
	({
		tradStream: '',
		tradSound: '',
		tradPro: '',
		tradCamera: '',
		contSound: '',
		contPro: '',
		...over
	}) as TeamsInput['services'][number]['slots'];
function input(over: Partial<TeamsInput> = {}): TeamsInput {
	return { rota: 'Sam', stored: [], training: null, services: [], today: TODAY, ...over };
}
const teams = (over: Partial<TeamsInput> = {}) =>
	teamsFor(input(over)).map((m) => `${m.team}:${m.level}${m.derived ? '*' : ''}`);

describe('teamsFor', () => {
	it('is empty for nobody with nothing', () => {
		expect(teams()).toEqual([]);
	});

	it('derives AV from the Training tab (Training or Trained, not Not trained)', () => {
		const t = (sound: string) => ({ sound, pro: '', stream: '', camera: '' });
		expect(teams({ training: t('Trained') })).toEqual(['av:member*']);
		expect(teams({ training: t('Training') })).toEqual(['av:member*']);
		expect(teams({ training: t('Not trained') })).toEqual([]);
		expect(teams({ training: { ...t(''), camera: 'Trained' } })).toEqual(['av:member*']);
	});

	it('derives Creative from Photo or Video training, and the two are separate', () => {
		const base = { sound: '', pro: '', stream: '', camera: '' };
		expect(teams({ training: { ...base, photo: 'Training' } })).toEqual(['creative:member*']);
		expect(teams({ training: { ...base, video: 'Trained' } })).toEqual(['creative:member*']);
		expect(teams({ training: { ...base, sound: 'Trained', photo: 'Trained' } })).toEqual([
			'av:member*',
			'creative:member*'
		]);
	});

	it('derives Creative from Roster "Creative rota", with its source named', () => {
		expect(teams({ creativeRota: true })).toEqual(['creative:member*']);
		expect(teams({ creativeRota: false })).toEqual([]);
		expect(derivedFrom(input({ creativeRota: true })).get('creative')).toEqual(['roster']);
		// No Roster name, nothing derived.
		expect(teams({ rota: '', creativeRota: true })).toEqual([]);
	});

	it('counts a slot in the last 26 weeks, with the window edge exact', () => {
		const since = derivedSince(TODAY);
		expect(since).toBe('2026-06-03');
		const row = (date: string) => ({ date, slots: slots({ tradSound: 'Sam' }) });
		expect(teams({ services: [row(since)] })).toEqual(['av:member*']);
		expect(teams({ services: [row('2026-06-02')] })).toEqual([]);
	});

	it('counts any slot ahead, and matches the name without case or spaces mattering', () => {
		expect(
			teams({ services: [{ date: '2027-03-07', slots: slots({ contPro: ' sam ' }) }] })
		).toEqual(['av:member*']);
		expect(teams({ services: [{ date: '2027-03-07', slots: slots({ contPro: 'Pat' }) }] })).toEqual(
			[]
		);
	});

	it('puts Photo and Video slots in Creative, not AV', () => {
		const s = { date: '2026-12-06', slots: { ...slots(), photo: 'Sam' } };
		expect(teams({ services: [s] })).toEqual(['creative:member*']);
	});

	it('derives nothing for someone off the Roster (no rota name)', () => {
		const s = { date: '2026-12-06', slots: slots({ tradSound: 'Sam' }) };
		expect(teams({ rota: '', services: [s] })).toEqual([]);
	});

	it('adds stored rows to derived ones, and a stored member row cannot undo a derived one', () => {
		const s = { date: '2026-12-06', slots: slots({ tradSound: 'Sam' }) };
		expect(teams({ services: [s], stored: [{ team: 'creative', level: 'member' }] })).toEqual([
			'av:member*',
			'creative:member'
		]);
	});

	it('a lead is also a member: one entry at the highest level, role strings for both', () => {
		const m = teamsFor(input({ stored: [{ team: 'creative', level: 'lead' }] }));
		expect(m).toEqual([{ team: 'creative', level: 'lead', derived: false }]);
		expect(teamRolesFor(m, { youthOn: true })).toEqual(['creative:lead', 'creative:member']);
		const dup = teamsFor(
			input({
				stored: [
					{ team: 'worship', level: 'member' },
					{ team: 'worship', level: 'lead' }
				]
			})
		);
		expect(dup).toEqual([{ team: 'worship', level: 'lead', derived: false }]);
	});

	it('marks a derived Creative member who is also a stored lead as derived and lead', () => {
		const s = { date: '2026-12-06', slots: { ...slots(), video: 'Sam' } };
		expect(teams({ services: [s], stored: [{ team: 'creative', level: 'lead' }] })).toEqual([
			'creative:lead*'
		]);
	});
});

describe('accessFor with teams', () => {
	const sam = { rota: 'Sam', email: 'sam@example.com', status: 'On rota' };
	const base = {
		email: 'sam@example.com',
		person: sam,
		coordinatorsText: '',
		adminEmailsText: '',
		grants: [] as GrantRole[]
	};

	it('hands out the team role for each old grant, and no longer the old string', () => {
		const pairs: [GrantRole, string][] = [
			['worship', 'worship:member'],
			['worshipLead', 'worship:lead'],
			['creativeLead', 'creative:lead'],
			['youthCreator', 'youth:member'],
			['youthApprover', 'youth:lead']
		];
		for (const [g, t] of pairs) {
			const a = accessFor({ ...base, grants: [g], youthOn: true })!;
			expect(a.roles, g).not.toContain(g);
			expect(a.roles, g).toContain(t);
		}
		// A lead is also a member.
		expect(accessFor({ ...base, grants: ['worshipLead'] })!.roles).toContain('worship:member');
	});

	it('drops youth team roles while the Youth account setting is off (the old youth grant strings are not handed out)', () => {
		const off = accessFor({ ...base, grants: ['youthCreator', 'youthApprover'], youthOn: false })!;
		expect(off.roles).not.toContain('youthCreator');
		expect(off.roles.filter((r) => String(r).startsWith('youth:'))).toEqual([]);
		const stored = accessFor({ ...base, teamRows: [{ team: 'youth', level: 'lead' }] })!;
		expect(stored.roles.filter((r) => String(r).startsWith('youth:'))).toEqual([]);
		const on = accessFor({ ...base, teamRows: [{ team: 'youth', level: 'lead' }], youthOn: true })!;
		expect(on.roles).toEqual(expect.arrayContaining(['youth:lead', 'youth:member']));
	});

	it('makes someone on the Creative rota (Not on rota) a volunteer and a derived Creative member', () => {
		const off = { rota: 'Jordan', email: 'jordan@example.com', status: 'Not on rota' };
		const a = accessFor({ ...base, email: off.email, person: { ...off, creativeRota: true } })!;
		expect(a.role).toBe('volunteer');
		// On a rota (step 8 of docs/CREATIVE-SPLIT-PLAN.md): either rota counts.
		expect(a.onRota).toBe(true);
		expect(a.roles).toContain('creative:member');
		// Not on either rota: still no way in without a grant.
		expect(accessFor({ ...base, email: off.email, person: off })).toBeNull();
		expect(
			accessFor({ ...base, email: off.email, person: { ...off, creativeRota: false } })
		).toBeNull();
		// A Creative rota row with no email cannot match an address, so it never admits.
		expect(
			accessFor({ ...base, email: 'x@example.com', person: { ...off, creativeRota: true } })
		).toBeNull();
	});

	it('adds derived AV from the Training row and a schedule job', () => {
		const a = accessFor({
			...base,
			today: TODAY,
			teamTraining: { sound: 'Trained', pro: '', stream: '', camera: '' }
		})!;
		expect(a.roles).toContain('av:member');
		const b = accessFor({
			...base,
			today: TODAY,
			teamServices: [{ date: '2026-12-06', slots: slots({ tradStream: 'Sam' }) }]
		})!;
		expect(b.roles).toContain('av:member');
		// On rota in the Roster's AV column is AV membership by itself (slice 5), so a new AV
		// volunteer with no slot or Training mark yet keeps every AV capability.
		expect(accessFor({ ...base })!.roles).toEqual(['volunteer', 'av:member']);
	});

	it('a Creative-only volunteer (no AV column, no AV mark or slot) holds no AV capability', () => {
		const a = accessFor({
			...base,
			person: { ...sam, status: 'Creative' },
			teamRows: [{ team: 'creative', level: 'member' }]
		});
		// Base role here follows the Sheet's sign-in rule; whatever it is, AV is not derived.
		expect(a?.roles ?? []).not.toContain('av:member');
		// swaps.use is both teams' now (Photo and Video swap inside the Creative rota, swaps.ts).
		for (const cap of AV_TEAM_CAPS.filter((c) => c !== 'swaps.use'))
			expect(can(a?.roles ?? [], cap as never), cap).toBe(false);
	});

	it('an old AV Training mark never hands AV capabilities to someone off the rota (guest)', () => {
		const a = accessFor({
			...base,
			person: { ...sam, status: 'Not on rota' },
			grants: ['viewer'],
			today: TODAY,
			teamTraining: { sound: 'Trained', pro: '', stream: '', camera: '' }
		})!;
		expect(a.role).toBe('guest');
		expect(a.roles).not.toContain('av:member');
		expect(can(a.roles, 'gear.read')).toBe(false);
	});

	it('lets someone off the Roster in by a stored team row, with no derived roles', () => {
		const off = {
			...base,
			person: null,
			email: 'jordan@example.com',
			teamRows: [{ team: 'creative' as const, level: 'member' as const }]
		};
		const a = accessFor(off)!;
		expect(a.role).toBe('guest');
		expect(a.roles).toEqual(['guest', 'creative:member']);
		expect(accessFor({ ...off, teamRows: [] })).toBeNull();
	});
});

describe('mayManageTeamMember', () => {
	const lead = (t: string) => leadTeamsOf([`${t}:lead`, `${t}:member`]);
	it('lets admins manage any team and level, but never an AV lead', () => {
		for (const team of ['av', 'creative', 'youth', 'worship'] as const)
			expect(mayManageTeamMember(true, [], team, 'member')).toBe(true);
		for (const team of ['creative', 'youth', 'worship'] as const)
			expect(mayManageTeamMember(true, [], team, 'lead')).toBe(true);
		expect(mayManageTeamMember(true, [], 'av', 'lead')).toBe(false);
	});
	it('lets a lead manage members of their own team only, never leads', () => {
		for (const team of ['creative', 'youth', 'worship'] as const) {
			expect(mayManageTeamMember(false, lead(team), team, 'member')).toBe(true);
			expect(mayManageTeamMember(false, lead(team), team, 'lead')).toBe(false);
		}
		expect(mayManageTeamMember(false, lead('creative'), 'youth', 'member')).toBe(false);
		expect(mayManageTeamMember(false, lead('creative'), 'worship', 'member')).toBe(false);
	});
	it('gives nobody else any power, leaders included (AV comes from the Sheet)', () => {
		expect(mayManageTeamMember(false, [], 'av', 'member')).toBe(false);
		expect(mayManageTeamMember(false, [], 'creative', 'member')).toBe(false);
		expect(mayManageTeamMember(false, [], 'youth', 'member')).toBe(false);
		expect(mayManageTeamMember(false, [], 'creative', 'member')).toBe(false);
	});
	it('lets a youth member be added only by the youth lead or an admin', () => {
		expect(mayManageTeamMember(false, lead('creative'), 'youth', 'member')).toBe(false);
		expect(mayManageTeamMember(false, lead('youth'), 'youth', 'member')).toBe(true);
		expect(mayManageTeamMember(true, [], 'youth', 'member')).toBe(true);
	});
});
