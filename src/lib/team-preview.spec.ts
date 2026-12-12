// "What this person sees": previewFor over the personas in docs/TEAMS-PLAN.md. The preview
// asks the same functions the real frame asks, so these also pin the frame itself.
import { describe, expect, it } from 'vitest';
import { adminGroupsFor } from './admin-nav';
import { can, rolesOf, type AnyRole } from './capabilities';
import { CAPABILITY_NAMES } from './capabilities';
import { CAPABILITY_WORDS, canWords } from './capability-words';
import { previewFor, whoWords } from './team-preview';
import { worshipBar, worshipItemsFor } from './team';
import { worshipLeadGroups } from './lead-nav';
import { focusNav } from './team-focus';
import { ORDERS } from './home/persona';
import { defOf } from './home/registry';

const on = { youthOn: true };
const off = { youthOn: false };
const ids = (p: ReturnType<typeof previewFor>) => p.views.map((v) => v.id);
const view = (p: ReturnType<typeof previewFor>, id: string) => p.views.find((v) => v.id === id)!;
const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe('previewFor: the personas', () => {
	it('a volunteer: the team frame only, three places in the phone bar, no leaders area', () => {
		// An AV volunteer: On rota in the AV column holds av:member (slice 5 of TEAM-AUDIENCES-PLAN).
		const p = previewFor(['volunteer', 'av:member'], on);
		expect(ids(p)).toEqual(['team']);
		const team = view(p, 'team');
		expect(team.title).toBe('My Sundays');
		expect(team.sections.map((s) => s.label)).toEqual(['Schedule', 'Learn', 'Team']);
		expect(labels(team.bar)).toEqual(['My Sundays', 'This Sunday', 'Academy']);
		// Social and Shoots are the Creative team's (social.read, shoots.read, step 7): not in an AV-only volunteer's frame.
		expect(labels(team.more)).not.toContain('Shoots');
		expect(labels(team.more)).not.toContain('Social');
		expect(p.who).toEqual(['Team member', 'AV member']);
		const words = p.can.flatMap((g) => g.items.map((i) => i.key));
		expect(words).toContain('team.enter');
		expect(words).not.toContain('rota.read');
		expect(words).not.toContain('roles.manage');
	});

	it('a leader: the team, worship and leader frames, the phone bar led by Today', () => {
		const p = previewFor(['coordinator'], on);
		expect(ids(p)).toEqual(['team', 'worship', 'admin']);
		const admin = view(p, 'admin');
		expect(admin.title).toBe('Leaders');
		expect(labels(admin.bar)).toEqual(['Today', 'Schedule', 'People']);
		expect(admin.sections.map((s) => s.label)).toEqual(['Run the team', 'Manage']);
		// People says its tabs as a quiet line, and Roles is not among them for a coordinator.
		const people = admin.sections[0].items.find((i) => i.label === 'People')!;
		expect(people.detail).toContain('Enquiries');
		expect(people.detail).not.toContain('Roles');
	});

	it('an admin: everything a leader has, plus Roles under People', () => {
		const p = previewFor(['admin'], on);
		expect(ids(p)).toEqual(['team', 'worship', 'admin']);
		const people = view(p, 'admin').sections[0].items.find((i) => i.label === 'People')!;
		expect(people.detail).toContain('Roles');
		expect(p.who).toEqual(['Admin']);
	});

	it('a worship lead off the rota: Worship and the editors, never the team frame', () => {
		const p = previewFor(rolesOf('guest', ['worshipLead'], ['worship:lead']), on);
		expect(ids(p)).toEqual(['worship', 'admin']);
		// The Worship workspace's own Lead group (2026-12-10): the band desk, then the leader pages
		// a worship leader off the rota opens, each in worship words.
		expect(labels(view(p, 'worship').bar)).toEqual(['Overview', 'Order', 'Academy', 'Lead']);
		const lead = view(p, 'worship').sections.find((s) => s.label === 'Lead')!;
		expect(labels(lead.items)).toEqual([
			'Band rota',
			'Order of worship',
			'Team news',
			'Events',
			'Guides',
			'Team health',
			'Your team'
		]);
		expect(lead.items[0].href).toBe('/admin/worship/band');
		// Requests, then the person's own profile and Settings (flow audit 2026-12-11).
		expect(labels(view(p, 'worship').more)).toEqual([
			'News',
			'Team',
			"Something's wrong?",
			'Requests',
			'My details',
			'Settings'
		]);
		expect(view(p, 'admin').title).toBe('Editing');
		expect(p.who).toEqual(['Worship leader']);
	});

	it('a Creative leader off the rota: Guides and Social, and the Creative rota under People', () => {
		const p = previewFor(rolesOf('guest', ['creativeLead'], ['creative:lead']), on);
		expect(ids(p)).toEqual(['guest', 'admin']);
		expect(labels(view(p, 'guest').bar)).toEqual(['Overview', 'Guides', 'Social']);
		// Galleries is shelved (SHELVED_NAV): no item, the page still opens.
		// The shared team pages that are not AV kit, then the foot (flow audit 2026-12-11).
		expect(labels(view(p, 'guest').more)).toEqual([
			'Academy',
			'Shoots',
			'Brand kit',
			'News',
			'Requests',
			'Team directory',
			'Insights',
			'My details',
			'Settings'
		]);
		const people = view(p, 'admin')
			.sections.flatMap((s) => s.items)
			.find((i) => i.label === 'People')!;
		// People opens on the Creative rota (the Creative desk, step 2); Your team is under its More.
		expect(people.href).toBe('/admin/creative/people');
		expect(p.can.flatMap((g) => g.items.map((i) => i.key))).toContain('teams.lead');
		expect(p.who).toEqual(['Creative leader']);
	});

	it('a youth creator off the rota: the Youth board with the switch on, nothing with it off', () => {
		const roles = rolesOf('guest', ['youthCreator'], ['youth:member']);
		const yes = previewFor(roles, on);
		expect(ids(yes)).toEqual(['guest']);
		expect(labels(view(yes, 'guest').bar)).toEqual(['Youth']);
		// The area keeps its name off the rota (flow audit 2026-12-11), never a bare "Read".
		expect(view(yes, 'guest').sections.map((s) => s.label)).toEqual(['Learn', 'Team']);
		expect(yes.who).toEqual(['Youth social member']);
		const no = previewFor(roles, off);
		expect(no.views).toEqual([]);
		expect(no.empty).toBe(true);
		expect(no.can).toEqual([]);
	});

	it('a youth lead sees Your team only while the switch is on', () => {
		const roles = rolesOf('guest', ['youthApprover'], ['youth:lead']);
		expect(can(roles, 'teams.lead')).toBe(true);
		expect(ids(previewFor(roles, on))).toEqual(['guest', 'admin']);
		expect(previewFor(roles, off).views).toEqual([]);
	});

	it('shows Social only to the roles that can open it, and leaves the youth item out when off', () => {
		const vol = previewFor(['volunteer'], off);
		expect(labels(view(vol, 'team').more)).not.toContain('Social');
		const member = previewFor(['volunteer', 'creative:member'], off);
		expect(labels(view(member, 'team').more)).toContain('Social');
		expect(previewFor(rolesOf('guest', ['youthCreator'], ['youth:member']), off).views).toEqual([]);
	});
});

describe('previewFor: the same functions as the real frame', () => {
	const personas: AnyRole[][] = [
		['volunteer'],
		['coordinator'],
		['admin'],
		['guest', 'viewer'],
		['guest', 'editor'],
		['guest', 'worship', 'worship:member'],
		['guest', 'creativeLead', 'creative:lead']
	];
	for (const roles of personas) {
		it(`${roles.join(', ')}: team and guest frames come from focusNav, worship from its list, admin from adminGroupsFor`, () => {
			const p = previewFor(roles, on);
			for (const focusOn of [false, true]) {
				const frames = focusOn ? p.focus : p.views;
				const f = focusNav({ roles, focusOn, youthOn: true });
				const v = frames.find((x) => x.id === 'team' || x.id === 'guest');
				if (v) {
					expect(v.sections.flatMap((s) => s.items.map((i) => i.href))).toEqual(
						f.sections.flatMap((s) => s.items.map((i) => i.href))
					);
					expect(v.other.map((i) => i.href)).toEqual(f.other.map((i) => i.href));
					if (v.id === 'team') {
						expect(v.bar.map((i) => i.href)).toEqual(f.bar.map((i) => i.href));
						expect(v.more.map((i) => i.href)).toEqual(f.more.map((i) => i.href));
					}
				}
			}
			const w = p.views.find((x) => x.id === 'worship');
			if (w) {
				const lead = worshipLeadGroups(roles);
				expect(w.bar.map((i) => i.href)).toEqual([
					...worshipBar(worshipItemsFor(roles, false)).map((i) => i.href),
					...(lead.length ? [lead[0].href] : [])
				]);
				expect(w.more.map((i) => i.href)).toEqual(
					worshipItemsFor(roles, false)
						.filter((i) => !worshipBar(worshipItemsFor(roles, false)).includes(i))
						.map((i) => i.href)
				);
			}
			const groups = adminGroupsFor(roles);
			const admin = p.views.find((x) => x.id === 'admin');
			expect(!!admin).toBe(can(roles, 'admin.enter') && groups.length > 0);
			if (admin) {
				expect(admin.bar.map((i) => i.href)).toEqual(groups.slice(0, 3).map((g) => g.href));
				expect(admin.more.map((i) => i.href)).toEqual(groups.slice(3).map((g) => g.href));
			}
		});
	}

	it('the capability list is exactly what `can` says, by area, in plain words', () => {
		for (const roles of personas) {
			const listed = canWords(roles).flatMap((g) => g.items.map((i) => i.key));
			expect([...listed].sort()).toEqual(CAPABILITY_NAMES.filter((k) => can(roles, k)).sort());
		}
	});

	it('has plain words for every capability and no em-dashes', () => {
		expect(Object.keys(CAPABILITY_WORDS).sort()).toEqual([...CAPABILITY_NAMES].sort());
		for (const [k, w] of Object.entries(CAPABILITY_WORDS)) {
			expect(w.words.length, k).toBeGreaterThan(8);
			expect(w.words, k).not.toMatch(/—/);
			expect(w.words, k).not.toMatch(/[a-z]+\.[a-z]+/);
		}
	});
});

describe('previewFor: Team focus and the home', () => {
	it('views is today (focus off), focus is focusNav with focus on, and the own choice applies', () => {
		const roles = rolesOf('guest', ['creativeLead'], ['creative:member', 'creative:lead']);
		const p = previewFor(roles, { youthOn: true, teamFocusOn: false });
		expect(p.live).toBe(false);
		expect(p.focus.find((v) => v.id === 'guest')!.focused).toBe(true);
		expect(p.views.find((v) => v.id === 'guest')!.focused).toBe(false);
		// A focused guest reads one list under one heading; today's frame has the three areas.
		expect(p.focus.find((v) => v.id === 'guest')!.sections).toHaveLength(1);
		const everything = previewFor(roles, { youthOn: true, showEverything: true });
		expect(everything.showsEverything).toBe(true);
		// Show everything: no ordering and no Other teams group (a place only focus adds may appear).
		const g = everything.focus.find((v) => v.id === 'guest')!;
		expect(g.focused).toBe(false);
		expect(g.other).toEqual([]);
	});

	it('an AV-only volunteer has nothing in Other teams after step 7, and the live flag follows the hub setting', () => {
		const av = previewFor(['volunteer', 'av:member'], { youthOn: true, teamFocusOn: true });
		expect(av.live).toBe(true);
		const team = av.focus.find((v) => v.id === 'team')!;
		expect(team.focused).toBe(true);
		expect(team.other).toEqual([]);
		expect(av.views.find((v) => v.id === 'team')!.other).toEqual([]);
	});

	it('someone with no team is unchanged by focus', () => {
		const p = previewFor(['volunteer'], on);
		expect(p.focus).toEqual(p.views);
	});

	it('home lists the persona order, only modules that exist, and nothing for a no-Sundays guest', () => {
		const p = previewFor(['coordinator'], on);
		expect(p.home?.persona).toBe('coordinator');
		expect(p.home!.modules.map((m) => m.id)).toEqual(ORDERS.coordinator.filter((id) => defOf(id)));
		expect(p.home!.modules[0].title).toBe('Welcome line');
		const other = previewFor(['volunteer'], on);
		expect(other.home?.persona).toBe('other');
		expect(previewFor(rolesOf('guest', ['viewer']), on).home).toBeNull();
	});

	it('draws no contact detail: roles in, navigation words out', () => {
		const json = JSON.stringify(previewFor(['admin'], on));
		expect(json).not.toMatch(/@/);
		expect(json).not.toMatch(/\d{3}[-. ]\d{3,4}/);
	});
});

describe('whoWords', () => {
	it('names the strongest base role, grants and one line per team at its highest level', () => {
		expect(whoWords(['volunteer', 'creative:member', 'creative:lead'])).toEqual([
			'Team member',
			'Creative leader'
		]);
		expect(whoWords(['coordinator', 'editor'])).toEqual(['AV leader', 'Editor']);
		expect(whoWords(['volunteer', 'av:member'])).toEqual(['Team member', 'AV member']);
		expect(whoWords(['guest', 'viewer'])).toEqual(['Church staff']);
	});
});
