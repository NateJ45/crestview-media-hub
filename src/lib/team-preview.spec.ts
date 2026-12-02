// "What this person sees": previewFor over the personas in docs/TEAMS-PLAN.md. The preview
// asks the same functions the real frame asks, so these also pin the frame itself.
import { describe, expect, it } from 'vitest';
import { adminGroupsFor } from './admin-nav';
import { can, rolesOf, type AnyRole } from './capabilities';
import { CAPABILITY_NAMES } from './capabilities';
import { CAPABILITY_WORDS, canWords } from './capability-words';
import { focusFrames, previewFor, whoWords } from './team-preview';
import { framePlan } from './team';

const on = { youthOn: true };
const off = { youthOn: false };
const ids = (p: ReturnType<typeof previewFor>) => p.views.map((v) => v.id);
const view = (p: ReturnType<typeof previewFor>, id: string) => p.views.find((v) => v.id === id)!;
const labels = (items: { label: string }[]) => items.map((i) => i.label);

describe('previewFor: the personas', () => {
	it('a volunteer: the team frame only, three places in the phone bar, no coordinator area', () => {
		const p = previewFor(['volunteer'], on);
		expect(ids(p)).toEqual(['team']);
		const team = view(p, 'team');
		expect(team.title).toBe('My Sundays');
		expect(team.sections.map((s) => s.label)).toEqual(['Schedule', 'Academy', 'Team']);
		expect(labels(team.bar)).toEqual(['My Sundays', 'This Sunday', 'Academy']);
		expect(labels(team.more)).toContain('Shoots');
		expect(labels(team.more)).toContain('Social');
		expect(p.who).toEqual(['Media Team']);
		const words = p.can.flatMap((g) => g.items.map((i) => i.key));
		expect(words).toContain('team.enter');
		expect(words).not.toContain('rota.read');
		expect(words).not.toContain('roles.manage');
	});

	it('a coordinator: the team, worship and coordinator frames, the phone bar led by Today', () => {
		const p = previewFor(['coordinator'], on);
		expect(ids(p)).toEqual(['team', 'worship', 'admin']);
		const admin = view(p, 'admin');
		expect(admin.title).toBe('Coordinators');
		expect(labels(admin.bar)).toEqual(['Today', 'Schedule', 'People']);
		expect(admin.sections.map((s) => s.label)).toEqual(['Run the team', 'Manage']);
		// People says its tabs as a quiet line, and Roles is not among them for a coordinator.
		const people = admin.sections[0].items.find((i) => i.label === 'People')!;
		expect(people.detail).toContain('Everyone');
		expect(people.detail).not.toContain('Roles');
	});

	it('an admin: everything a coordinator has, plus Roles under People', () => {
		const p = previewFor(['admin'], on);
		expect(ids(p)).toEqual(['team', 'worship', 'admin']);
		const people = view(p, 'admin').sections[0].items.find((i) => i.label === 'People')!;
		expect(people.detail).toContain('Roles');
		expect(p.who).toEqual(['Admin']);
	});

	it('a worship lead off the rota: Worship and the editors, never the team frame', () => {
		const p = previewFor(rolesOf('guest', ['worshipLead'], ['worship:lead']), on);
		expect(ids(p)).toEqual(['worship', 'admin']);
		expect(labels(view(p, 'worship').bar)).toEqual(['Overview', 'Order', 'Academy']);
		expect(labels(view(p, 'worship').more)).toEqual(['News']);
		expect(view(p, 'admin').title).toBe('Editing');
		expect(p.who).toEqual(['Worship lead']);
	});

	it('a Creative lead off the rota: Guides and Social, and Your team under People', () => {
		const p = previewFor(rolesOf('guest', ['creativeLead'], ['creative:lead']), on);
		expect(ids(p)).toEqual(['guest', 'admin']);
		expect(labels(view(p, 'guest').bar)).toEqual(['Overview', 'Guides', 'Social']);
		expect(view(p, 'guest').more).toEqual([]);
		const people = view(p, 'admin')
			.sections.flatMap((s) => s.items)
			.find((i) => i.label === 'People')!;
		expect(people.href).toBe('/admin/people/team');
		expect(p.can.flatMap((g) => g.items.map((i) => i.key))).toContain('teams.lead');
		expect(p.who).toEqual(['Creative lead']);
	});

	it('a youth creator off the rota: the Youth board with the switch on, nothing with it off', () => {
		const roles = rolesOf('guest', ['youthCreator'], ['youth:member']);
		const yes = previewFor(roles, on);
		expect(ids(yes)).toEqual(['guest']);
		expect(labels(view(yes, 'guest').bar)).toEqual(['Youth']);
		expect(view(yes, 'guest').sections[0].label).toBe('Read');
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
		expect(labels(view(vol, 'team').more)).toContain('Social');
		const items = framePlan(rolesOf('guest', ['youthCreator']), 'guest', off).items;
		expect(items).toEqual([]);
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
		it(`${roles.join(', ')}: team, worship and guest frames come from framePlan, admin from adminGroupsFor`, () => {
			const p = previewFor(roles, on);
			for (const kind of ['team', 'worship', 'guest'] as const) {
				const v = p.views.find((x) => x.id === kind);
				if (!v) continue;
				const plan = framePlan(roles, kind, on);
				expect(v.sections.flatMap((s) => s.items.map((i) => i.href))).toEqual(
					plan.areas.flatMap((a) => a.items.map((i) => i.href))
				);
				expect(v.bar.map((i) => i.href)).toEqual(plan.bar.map((i) => i.href));
				expect(v.more.map((i) => i.href)).toEqual(plan.rest.map((i) => i.href));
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

describe('previewFor: the slots for the next steps', () => {
	it('focus is the unfocused frame today, and home is null', () => {
		for (const roles of [['volunteer'], ['coordinator'], ['admin']] as AnyRole[][]) {
			for (const teamFocusOn of [false, true]) {
				const p = previewFor(roles, { youthOn: true, teamFocusOn });
				expect(p.focus).toEqual(p.views);
				expect(p.home).toBeNull();
			}
		}
		const p = previewFor(['volunteer'], on);
		expect(focusFrames(p.views, ['volunteer'], on)).toBe(p.views);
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
			'Media Team',
			'Creative lead'
		]);
		expect(whoWords(['coordinator', 'editor'])).toEqual(['Coordinator', 'Editor']);
		expect(whoWords(['volunteer', 'av:member'])).toEqual(['Media Team', 'AV member']);
		expect(whoWords(['guest', 'viewer'])).toEqual(['Church staff']);
	});
});
