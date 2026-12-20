// focusNav for every persona in docs/TEAMS-PLAN.md "Personas, before and after", focus on and
// off. Off must equal today's frame (items with a bar flag in the bar, the rest in More, three
// areas in the sidebar), and nothing a person may open is ever removed: it is somewhere.
import { describe, expect, it } from 'vitest';
import { can, rolesOf, type AnyRole, type GrantRole } from './capabilities';
import {
	guestWorkspace,
	NAV_SECTIONS,
	notShelved,
	notShelvedGuest,
	SHELVED_NAV,
	teamWorkspace,
	worshipWorkspace
} from './team';
import type { TeamRole } from './teams';
import {
	creativeHasSundays,
	currentTeam,
	focusNav,
	workspaceLanding,
	workspaceTeams,
	OTHER_TEAMS,
	showEverythingDefault,
	showEverythingFor,
	teamsOfRoles,
	type FocusNav
} from './team-focus';

type Base = 'volunteer' | 'guest' | 'coordinator' | 'admin';
const roles = (base: Base, grants: GrantRole[] = [], teams: TeamRole[] = []) =>
	rolesOf(base, grants, teams);

const hrefs = (items: readonly { href: string }[]) => items.map((i) => i.href);
const sidebar = (n: FocusNav) => n.sections.flatMap((s) => hrefs(s.items));
const everything = (n: FocusNav) => [...sidebar(n), ...hrefs(n.other)].sort();

/** Today's frame for a roles list, written out from the workspace lists (the pre-focus code). */
function today(r: AnyRole[], youthOn = false) {
	const canTeam = can(r, 'team.enter');
	const items = (canTeam ? teamWorkspace : guestWorkspace).filter(
		(i) =>
			(canTeam ? notShelved(i) : notShelvedGuest(i)) &&
			(!i.cap || can(r, i.cap)) &&
			(!i.anyCap || i.anyCap.some((c) => can(r, c) && (c !== 'social.youth.make' || youthOn))) &&
			(!i.youth || youthOn) &&
			!i.focusOnly &&
			!i.chat
	);
	return {
		sections: NAV_SECTIONS.map((s) => ({
			id: s.id,
			label: s.label,
			items: hrefs(items.filter((i) => i.section === s.id))
		})).filter((s) => s.items.length),
		bar: hrefs(items.filter((i) => i.bar)),
		more: hrefs(items.filter((i) => !i.bar))
	};
}
/** Every item a person may open with focus on (Show everything), the reference for "nothing removed". */
const all = (r: AnyRole[], youthOn = false) =>
	focusNav({ roles: r, focusOn: true, showEverything: true, youthOn });
const shape = (n: FocusNav) => ({
	sections: n.sections.map((s) => ({ id: s.id, label: s.label, items: hrefs(s.items) })),
	bar: hrefs(n.bar),
	more: hrefs(n.more)
});

const av = roles('volunteer', [], ['av:member']);
const photo = roles('volunteer', [], ['creative:member']);
const poster = roles('volunteer', [], ['creative:member']);
const creativeLeadOff = roles('guest', ['creativeLead'], ['creative:lead', 'creative:member']);
const avCreative = roles('volunteer', [], ['av:member', 'creative:member']);
const teen = roles('guest', ['youthCreator'], ['youth:member']);
const worship = roles('guest', ['worship'], ['worship:member']);
const staff = roles('guest', ['viewer']);
const coordinator = roles('coordinator', [], ['av:member']);
const admin = roles('admin');

const personas: { name: string; roles: AnyRole[]; youthOn?: boolean; sundays?: boolean }[] = [
	{ name: 'AV-only volunteer', roles: av },
	{ name: 'Creative photo', roles: photo, sundays: true },
	{ name: 'social poster on rota', roles: poster, sundays: false },
	{ name: 'social poster off rota (Creative leader)', roles: creativeLeadOff },
	{ name: 'AV plus Creative', roles: avCreative, sundays: true },
	{ name: 'teen youth creator', roles: teen, youthOn: true },
	{ name: 'worship band member', roles: worship },
	{ name: 'church staff', roles: staff },
	{ name: 'coordinator', roles: coordinator },
	{ name: 'admin', roles: admin }
];

describe('focusNav with focus off (today exactly)', () => {
	for (const p of personas) {
		it(`${p.name}: the frame is unchanged`, () => {
			const n = focusNav({
				roles: p.roles,
				focusOn: false,
				youthOn: p.youthOn,
				creativeSundays: p.sundays
			});
			expect(n.focused).toBe(false);
			expect(n.other).toEqual([]);
			if (workspaceTeams(p.roles).length < 2) {
				expect(shape(n)).toEqual(today(p.roles, p.youthOn));
				return;
			}
			// Two team workspaces: one team at a time, and between them nothing of today's is lost.
			const frames = workspaceTeams(p.roles).map((team) =>
				focusNav({ roles: p.roles, focusOn: false, creativeSundays: true, team })
			);
			const seen = new Set(frames.flatMap((x) => sidebar(x)));
			expect([...seen].sort()).toEqual(
				today(p.roles)
					.sections.flatMap((x) => x.items)
					.sort()
			);
		});
	}

	it('ignores a stored "Show everything" choice while focus is off', () => {
		for (const stored of [true, false, null]) {
			const n = focusNav({ roles: av, focusOn: false, showEverything: stored });
			expect(shape(n)).toEqual(today(av));
		}
	});

	it('keeps the three places of the team phone bar as before', () => {
		expect(hrefs(focusNav({ roles: av, focusOn: false }).bar)).toEqual([
			'/my',
			'/my/schedule/next',
			'/my/learn'
		]);
	});
});

describe('focusNav with focus on', () => {
	const on = (r: AnyRole[], extra: Partial<Parameters<typeof focusNav>[0]> = {}) =>
		focusNav({ roles: r, focusOn: true, ...extra });

	it('AV-only: same phone bar; Social and Shoots are not theirs at all (step 7); This Sunday and Gear stay', () => {
		const n = on(av);
		expect(n.focused).toBe(true);
		expect(hrefs(n.bar)).toEqual(['/my', '/my/schedule/next', '/my/learn']);
		expect(hrefs(n.other)).toEqual([]);
		expect(everything(n)).not.toContain('/my/social');
		expect(everything(n)).not.toContain('/my/shoots');
		expect(sidebar(n)).toContain('/my/schedule/next');
		expect(sidebar(n)).toContain('/my/gear');
		expect(sidebar(n)).not.toContain('/my/social');
		expect(sidebar(n)).not.toContain('/my/shoots');
		// Nothing removed: sidebar plus Other teams is every item they may open.
		expect(everything(n)).toEqual(everything(all(av)));
	});

	it('Creative with Sundays: Home (My Sundays), Shoots, Social; no Gear or This Sunday (AV only, slice 5)', () => {
		const n = on(photo, { creativeSundays: true });
		expect(hrefs(n.bar)).toEqual(['/my', '/my/shoots', '/my/social']);
		// The Academy leads the rest, under More.
		expect(hrefs(n.more)).toContain('/my/learn');
		expect(hrefs(n.other)).toEqual([]);
		expect(sidebar(n)).toContain('/my/social');
	});

	it('Creative with no Sundays (a social poster): Social, Shoots, Academy', () => {
		const n = on(poster, { creativeSundays: false });
		expect(hrefs(n.bar)).toEqual(['/my/social', '/my/shoots', '/my/learn']);
		expect(hrefs(n.other)).toEqual([]);
		// My Sundays is still in the sidebar: it is theirs (creative) and never removed.
		expect(sidebar(n)).toContain('/my');
	});

	it('Creative leader off the rota: Social, Shoots, Academy, For you; nothing dropped', () => {
		const n = on(creativeLeadOff);
		expect(hrefs(n.bar)).toEqual(['/my/social', '/my/shoots', '/my/learn']);
		expect(sidebar(n)).toContain('/my/for-you');
		expect(n.other).toEqual([]);
		expect(everything(n)).toEqual(everything(all(creativeLeadOff)));
		// With focus off the Academy is in the frame too (flow audit 2026-12-11): it is where a
		// Creative person off the rota lands. The bell stays focus only.
		const off = focusNav({ roles: creativeLeadOff, focusOn: false });
		expect(off.sections.flatMap((s) => hrefs(s.items))).toContain('/my/learn');
		expect(off.sections.flatMap((s) => hrefs(s.items))).not.toContain('/my/for-you');
	});

	it('AV plus Creative: the AV Team workspace first, Creative places a switch away', () => {
		const n = on(avCreative, { creativeSundays: true });
		expect(n.team).toBe('av');
		expect(hrefs(n.bar)).toEqual(['/my', '/my/schedule/next', '/my/learn']);
		expect(sidebar(n)).not.toContain('/my/shoots');
		expect(n.lead).toBe(0);
		expect(n.other).toEqual([]);
	});

	it('teen youth creator (switch on): Youth social, Academy, For you; no AV, no adult desk', () => {
		const n = on(teen, { youthOn: true });
		expect(hrefs(n.bar)).toEqual(['/my/social?account=youth', '/my/learn', '/my/for-you']);
		expect(sidebar(n).sort()).toEqual(
			// Settings at the foot (flow audit 2026-12-11): text size and theme always reach.
			['/my/for-you', '/my/learn', '/my/settings', '/my/social?account=youth'].sort()
		);
		expect(n.other).toEqual([]); // no social.read: the adult desk is not theirs to open
		expect(sidebar(n)).not.toContain('/my');
	});

	it('teen youth creator with the switch off has no youth team and no youth item', () => {
		// The youth role drops with the switch, and (step 6) so does the old raw youth grant: a
		// bare guest holds nothing, so there is no youth item, no Academy and no bell.
		const offRoles = roles('guest', ['youthCreator'], []);
		const n = on(offRoles, { youthOn: false });
		expect(n.focused).toBe(false);
		expect(everything(n)).toEqual([]);
	});

	it('worship-only and church staff are not focused (no frame team)', () => {
		for (const r of [worship, staff]) {
			const n = on(r);
			expect(n.focused).toBe(false);
		}
		// Church staff keep their frame; the worship team lives in the Worship workspace, not this list.
		expect(shape(on(staff))).toEqual(today(staff));
		expect(worshipWorkspace.some((i) => i.teams)).toBe(false); // the Worship workspace is untouched
	});

	it('leader and admin: "Show everything" is on by default; they still get one team at a time', () => {
		for (const r of [coordinator, admin]) {
			const n = on(r);
			expect(n.focused).toBe(false);
			expect(n.workspaces).toEqual(['av', 'creative']);
			expect(n.team).toBe('av');
			expect(sidebar(n)).toContain('/my/gear');
			expect(sidebar(n)).not.toContain('/my/social');
			expect(n.other).toEqual([]);
		}
	});

	it('a leader who turns "Show everything" off keeps both workspaces, nothing under Other teams', () => {
		const n = on(coordinator, { showEverything: false });
		expect(n.focused).toBe(true);
		expect(n.other).toEqual([]);
		expect(sidebar(on(coordinator, { showEverything: false, team: 'creative' }))).toContain(
			'/my/social'
		);
	});

	it('a volunteer who turns "Show everything" on gets today\'s frame', () => {
		const n = on(av, { showEverything: true });
		expect(n.focused).toBe(false);
		expect(shape(n)).toEqual(today(av));
	});

	it('a volunteer with no team yet is not focused: everything stays in view', () => {
		const n = on(roles('volunteer'));
		expect(n.focused).toBe(false);
		expect(shape(n)).toEqual(today(roles('volunteer')));
	});

	it('every item stays reachable for every persona (sidebar or Other teams)', () => {
		for (const p of personas) {
			const off = focusNav({ roles: p.roles, focusOn: false, youthOn: p.youthOn });
			const n = focusNav({
				roles: p.roles,
				focusOn: true,
				youthOn: p.youthOn,
				creativeSundays: p.sundays
			});
			expect(everything(n), p.name).toEqual(everything(all(p.roles, p.youthOn)));
			// The bar never exceeds three places, and bar plus More plus Other is the whole list.
			expect(n.bar.length, p.name).toBeLessThanOrEqual(Math.max(3, off.bar.length));
			expect([...hrefs(n.bar), ...hrefs(n.more), ...hrefs(n.other)].sort(), p.name).toEqual(
				everything(all(p.roles, p.youthOn))
			);
		}
	});

	it('/my/schedule/next, /my/gear and /my/help never leave the sidebar for anyone on AV', () => {
		for (const r of [av, avCreative]) {
			const n = on(r, { creativeSundays: true });
			expect(sidebar(n)).toEqual(
				expect.arrayContaining(['/my/schedule/next', '/my/gear', '/my/help'])
			);
		}
		// The help door is pinned to the foot for every team, never folded under "Other teams".
		const help = teamWorkspace.find((i) => i.href === '/my/help');
		expect(help).toMatchObject({ foot: true, anyCap: ['gear.read', 'shoots.read'] });
		expect(help?.teams).toBeUndefined();
	});

	it('a focused guest reads one list: the team first, then Academy, then For you', () => {
		const lead = on(creativeLeadOff);
		expect(lead.sections).toHaveLength(1);
		expect(hrefs(lead.sections[0].items)).toEqual(
			[
				'/my/social',
				'/my/shoots',
				'/my/learn',
				'/wiki',
				'/my/brand',
				'/my/galleries',
				'/my/for-you',
				// The shared team pages that are not AV kit (flow audit 2026-12-11), then the foot.
				'/my/news',
				'/my/requests',
				'/my/team/people',
				'/my/insights',
				'/my/details',
				'/my/settings'
			].filter((h) => sidebar(lead).includes(h))
		);
		const t = on(teen, { youthOn: true });
		expect(t.sections).toHaveLength(1);
		expect(hrefs(t.sections[0].items)).toEqual([
			'/my/social?account=youth',
			'/my/learn',
			'/my/for-you',
			'/my/settings'
		]);
	});

	it("More lists the areas in their one order and names a second team's rows", () => {
		const n = on(creativeLeadOff);
		const areas = n.more.map((i) => NAV_SECTIONS.findIndex((x) => x.id === i.section));
		expect(areas).toEqual([...areas].sort((x, y) => x - y));
		// Two workspaces: no second team's rows lead More (the other team is in the switcher).
		const both = on(avCreative, { creativeSundays: true });
		expect(both.lead).toBe(0);
		expect(both.leadLabel).toBe('');
		expect(on(av).leadLabel).toBe('');
	});

	it('For you is a bar place for a teen, so the count belongs on the bar', () => {
		expect(hrefs(on(teen, { youthOn: true }).bar)).toContain('/my/for-you');
		expect(hrefs(on(av).bar)).not.toContain('/my/for-you');
	});

	it('names the group "Other teams"', () => {
		expect(OTHER_TEAMS).toBe('Other teams');
	});
});

describe('helpers', () => {
	it('teamsOfRoles reads the team roles and ignores worship', () => {
		expect(teamsOfRoles(avCreative)).toEqual(['av', 'creative']);
		expect(teamsOfRoles(worship)).toEqual([]);
		expect(teamsOfRoles(undefined)).toEqual([]);
	});

	it('showEverything defaults to on for leaders and admins only', () => {
		expect(showEverythingDefault(coordinator)).toBe(true);
		expect(showEverythingDefault(admin)).toBe(true);
		expect(showEverythingDefault(av)).toBe(false);
		expect(showEverythingFor(av, null)).toBe(false);
		expect(showEverythingFor(av, true)).toBe(true);
		expect(showEverythingFor(coordinator, false)).toBe(false);
	});

	it('creativeHasSundays: a Photo slot or Training mark says yes; a stored row alone says no', () => {
		const base = { rota: 'Sam', today: '2026-12-02', services: [], training: null };
		expect(creativeHasSundays({ ...base, stored: [{ team: 'creative', level: 'member' }] })).toBe(
			false
		);
		expect(
			creativeHasSundays({
				...base,
				stored: [],
				training: { sound: '', pro: '', stream: '', camera: '', photo: 'Trained', video: '' }
			})
		).toBe(true);
	});
});

describe('the Team area groups', () => {
	it('draws Talk, Work, Kit and People in order, only the groups that hold an item', () => {
		const f = focusNav({ roles: ['admin', 'volunteer'], focusOn: false, chatOn: true });
		const team = f.sections.find((s) => s.id === 'team');
		const ids = (team?.groups ?? []).map((g) => g.id);
		expect(ids.every((id, i) => ids.indexOf(id) === i)).toBe(true);
		const order = ['talk', 'work', 'kit', 'people'];
		expect(ids).toEqual(order.filter((o) => ids.includes(o as never)));
		for (const g of team?.groups ?? []) expect(g.items.length).toBeGreaterThan(0);
		// The flat list keeps every item, in group order.
		expect(team?.items.length).toBeGreaterThanOrEqual(
			(team?.groups ?? []).reduce((n, g) => n + g.items.length, 0)
		);
	});

	it('leaves Chat out of Talk while chat is off, and the group with nothing else drops', () => {
		const on = focusNav({ roles: ['volunteer'], focusOn: false, chatOn: true });
		const off = focusNav({ roles: ['volunteer'], focusOn: false, chatOn: false });
		const talk = (f: typeof on) =>
			f.sections.find((s) => s.id === 'team')?.groups?.find((g) => g.id === 'talk');
		expect(talk(on)?.items.map((i) => i.href)).toContain('/my/chat');
		expect(talk(off)?.items.map((i) => i.href) ?? []).not.toContain('/my/chat');
	});

	it('does not group the guest list or the Worship workspace', () => {
		const guest = focusNav({ roles: ['guest', 'viewer'], focusOn: false });
		for (const s of guest.sections) expect(s.groups).toBeUndefined();
	});
});

describe('team workspaces (AV Team and Creative in the switcher)', () => {
	it('one workspace for one team, two for both teams and for leaders, none off the rota', () => {
		expect(workspaceTeams(av)).toEqual(['av']);
		expect(workspaceTeams(photo)).toEqual(['creative']);
		expect(workspaceTeams(roles('volunteer'))).toEqual(['av']); // no team yet
		expect(workspaceTeams(avCreative)).toEqual(['av', 'creative']);
		expect(workspaceTeams(coordinator)).toEqual(['av', 'creative']);
		expect(workspaceTeams(admin)).toEqual(['av', 'creative']);
		for (const r of [creativeLeadOff, teen, worship, staff]) expect(workspaceTeams(r)).toEqual([]);
	});

	it('someone with one workspace gets no team and the frame they had', () => {
		for (const r of [av, photo]) {
			const n = focusNav({ roles: r, focusOn: false, creativeSundays: true, team: 'creative' });
			expect(n.team).toBeUndefined();
			expect(shape(n)).toEqual(today(r));
		}
	});

	it('AV Team shows the booth, Creative shows the desk, shared places sit in both', () => {
		const a = focusNav({ roles: avCreative, focusOn: false, creativeSundays: true, team: 'av' });
		const c = focusNav({
			roles: avCreative,
			focusOn: false,
			creativeSundays: true,
			team: 'creative'
		});
		// This Sunday is in both: the booth's page, or the Creative Sunday brief.
		expect(sidebar(c)).toContain('/my/schedule/next');
		for (const h of ['/my/gear']) {
			expect(sidebar(a)).toContain(h);
			expect(sidebar(c)).not.toContain(h);
		}
		for (const h of ['/my/shoots', '/my/social', '/my/brand']) {
			expect(sidebar(c)).toContain(h);
			expect(sidebar(a)).not.toContain(h);
		}
		// News and For you are shelved (SHELVED_NAV): no item in either workspace.
		for (const h of ['/my/learn', '/my/settings']) {
			expect(sidebar(a)).toContain(h);
			expect(sidebar(c)).toContain(h);
		}
		expect(hrefs(c.bar)).toEqual(['/my', '/my/shoots', '/my/social']);
		expect([...a.bar, ...a.more].map((i) => i.href).sort()).toEqual(sidebar(a).sort());
	});

	it('Creative has My Sundays and the rota only for people with Photo or Video Sundays', () => {
		const c = focusNav({ roles: coordinator, focusOn: false, team: 'creative' });
		expect(sidebar(c)).not.toContain('/my');
		expect(sidebar(c)).not.toContain('/my/schedule');
		expect(hrefs(c.bar)).toEqual(['/my/social', '/my/shoots', '/my/learn']);
	});

	it('an unknown or missing stored team falls back to the first workspace', () => {
		for (const team of [undefined, null, 'youth', 'nope']) {
			expect(focusNav({ roles: avCreative, focusOn: false, team }).team).toBe('av');
		}
	});

	it('currentTeam: the page wins, then the stored choice, then the first', () => {
		const both = workspaceTeams(avCreative);
		expect(currentTeam('/my/social/formats', both, 'av')).toBe('creative');
		expect(currentTeam('/my/gear', both, 'creative')).toBe('av');
		expect(currentTeam('/my/schedule/next', both, 'creative')).toBe('creative');
		expect(currentTeam('/my/schedule/next', both, null)).toBe('av');
		expect(currentTeam('/my/learn', both, 'creative')).toBe('creative');
		expect(currentTeam('/my', both, 'creative')).toBe('creative');
		expect(currentTeam('/my/news', both, null)).toBe('av');
		expect(currentTeam('/my/news', both, 'worship')).toBe('av');
		expect(currentTeam('/my/social', ['av'], 'creative')).toBe('av');
		expect(currentTeam('/my', [], 'av')).toBeUndefined();
	});

	it('a switch lands on the team home: My Sundays, or Shoots (Social without it)', () => {
		expect(workspaceLanding('av', avCreative)).toBe('/my');
		expect(workspaceLanding('creative', avCreative)).toBe('/my/shoots');
	});

	it('with the home base on, a switch to Creative lands on the Creative home', () => {
		expect(workspaceLanding('creative', avCreative, true)).toBe('/my');
		expect(workspaceLanding('worship', avCreative, true)).toBe('/worship-team');
	});
});

describe('shelved places (SHELVED_NAV)', () => {
	it('a volunteer has no item for any, focus off or on', () => {
		for (const r of [av, photo, avCreative, coordinator]) {
			for (const focusOn of [false, true]) {
				const n = focusNav({ roles: r, focusOn, creativeSundays: true, team: 'av' });
				for (const h of SHELVED_NAV) expect(everything(n)).not.toContain(h);
			}
		}
	});

	it('an off-rota guest with notices.read keeps For you, and only that shelved place', () => {
		expect(can(creativeLeadOff, 'notices.read')).toBe(true);
		const n = focusNav({ roles: creativeLeadOff, focusOn: true });
		expect(sidebar(n)).toContain('/my/for-you');
		for (const h of SHELVED_NAV.filter((x) => x !== '/my/for-you'))
			expect(everything(n)).not.toContain(h);
	});
});
