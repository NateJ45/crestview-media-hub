// The rows of Tools and settings follow capabilities (src/lib/tools-page.ts): a row a person may not open is
// not in the page data, a leader's section is only for the team they lead, and the counts say what
// they should. Placeholder people only.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { buildToolsPage, NO_COUNTS, teamRows, teamTabs, type TeamCounts } from './tools-page.js';

const flags = { chatOn: true, youthOn: false, bandOn: true };
const counts: TeamCounts = {
	faults: 3,
	todos: 4,
	shoots: 1,
	learning: 5,
	signUps: 3,
	requests: 2,
	socialReady: 1
};
const page = (roles: AnyRole[]) => buildToolsPage({ roles, flags, counts });
const ids = (roles: AnyRole[], team: Parameters<typeof teamRows>[0]) =>
	teamRows(team, roles, flags, counts).map((r) => r.id);

describe('Tools page tabs', () => {
	it('a volunteer on one team has no tabs', () => {
		const p = page(['volunteer', 'av:member']);
		expect(p.tabs).toEqual([]);
		expect(p.views.map((v) => v.team)).toEqual(['av']);
	});

	it('a person on AV and Creative gets both as tabs', () => {
		const p = page(['volunteer', 'av:member', 'creative:member']);
		expect(p.tabs.map((t) => t.id)).toEqual(['av', 'creative']);
	});

	it('the band is a tab for a band member, and only then', () => {
		expect(teamTabs(['volunteer', 'av:member', 'worship:member'])).toEqual(['av', 'worship']);
		expect(teamTabs(['volunteer', 'av:member'])).toEqual(['av']);
	});
});

describe('Tools page rows follow capabilities', () => {
	it('an AV volunteer sees the kit, never Creative places', () => {
		const rows = ids(['volunteer', 'av:member'], 'av');
		expect(rows).toContain('gear');
		expect(rows).not.toContain('shoots');
		expect(rows).not.toContain('social');
		expect(rows).not.toContain('brand');
	});

	it('chat, news and people are not rows: they are Chat and Services now', () => {
		for (const team of ['av', 'creative', 'worship'] as const) {
			const hrefs = teamRows(team, ['volunteer', 'admin'], flags, counts).map((r) => r.href);
			for (const gone of ['/my/chat', '/my/news', '/worship-team/news', '/my/team/people'])
				expect(hrefs, team).not.toContain(gone);
		}
	});

	it('a two-team person gets each team its own rows', () => {
		const roles: AnyRole[] = ['volunteer', 'av:member', 'creative:member'];
		expect(ids(roles, 'av')).toContain('gear');
		expect(ids(roles, 'av')).not.toContain('shoots');
		expect(ids(roles, 'creative')).toContain('shoots');
		expect(ids(roles, 'creative')).toContain('brand');
		expect(ids(roles, 'creative')).not.toContain('gear');
	});

	it('a Creative member has no gear row even on a hand-made list', () => {
		expect(ids(['volunteer', 'creative:member'], 'creative')).not.toContain('gear');
	});

	it('rows come in the order Talk, Work, Kit, People', () => {
		const rows = teamRows('av', ['volunteer', 'admin'], flags, counts);
		const order = ['talk', 'work', 'kit', 'people'];
		const seen = rows.map((r) => order.indexOf(r.group));
		expect(seen).toEqual([...seen].sort((a, b) => a - b));
	});
});

describe('Tools page counts', () => {
	const rows = (roles: AnyRole[], team: Parameters<typeof teamRows>[0] = 'av') =>
		Object.fromEntries(teamRows(team, roles, flags, counts).map((r) => [r.id, r]));

	it('says what is open, in words', () => {
		const r = rows(['volunteer', 'admin']);
		expect(r.requests.value).toBe('2 open');
		expect(r.gear.value).toBe('3 open faults');
		expect(r.todos.value).toBe('4 open');
		expect(r.gear.alert).toBe(true);
	});

	it('says nothing is open as a calm line, not a zero', () => {
		const calm = teamRows('av', ['volunteer', 'admin'], flags, NO_COUNTS);
		const by = Object.fromEntries(calm.map((r) => [r.id, r]));
		expect(by.requests.value).toBe('');
		expect(by.gear.value).toBe('No open faults');
		expect(by.todos.value).toBe('Nothing open');
		expect(by.gear.alert).toBe(false);
	});

	it('uses the singular for one', () => {
		const one = teamRows('creative', ['volunteer', 'creative:member'], flags, {
			...counts,
			shoots: 1,
			socialReady: 1
		});
		const by = Object.fromEntries(one.map((r) => [r.id, r]));
		expect(by.shoots.value).toBe('1 shoot coming up');
		expect(by.social.value).toBe('1 post ready');
	});
});

describe('Leading this team', () => {
	it('a plain volunteer has no section', () => {
		for (const v of page(['volunteer', 'av:member']).views) expect(v.lead).toBeNull();
	});

	it('opens the lists of people on the People page, each under its own team', () => {
		const rows = (roles: AnyRole[], team: string) =>
			Object.fromEntries(
				(page(roles).views.find((v) => v.team === team)?.lead ?? []).map((r) => [r.label, r.href])
			);
		const av = rows(['volunteer', 'av:member', 'coordinator'], 'av');
		expect(av['People and scheduling']).toBe('/my/team/people?team=av&view=roster');
		expect(av['Band people']).toBeUndefined();
		const creative = rows(['volunteer', 'av:member', 'creative:lead'], 'creative');
		expect(creative['People and scheduling']).toBe('/my/team/people?team=creative&view=roster');
		expect(creative['Your team']).toBe('/admin/people/roles?view=team');
		for (const roles of [
			['guest', 'worshipLead', 'worship:lead'],
			['volunteer', 'admin']
		] as AnyRole[][]) {
			const band = rows(roles, 'worship');
			expect(band['Band people']).toBe('/my/team/people?team=worship&view=band');
			expect(band['Choir']).toBe('/my/team/people?team=worship&view=choir');
		}
	});

	it('a Creative leader leads Creative, and sees no section on the AV tab', () => {
		const p = page(['volunteer', 'av:member', 'creative:lead']);
		const av = p.views.find((v) => v.team === 'av')!;
		const creative = p.views.find((v) => v.team === 'creative')!;
		expect(av.lead).toBeNull();
		expect(creative.lead?.length).toBeGreaterThan(0);
	});

	it('shows each leader row with its state', () => {
		const p = page(['volunteer', 'admin']);
		const av = p.views.find((v) => v.team === 'av')!;
		expect(p.hub.find((r) => r.id === 'signups')?.value).toBe('3 new enquiries');
		expect(av.lead?.find((r) => r.id === 'training')?.value).toBe('5 learning');
	});

	it('keeps hub-wide settings out of the section', () => {
		const p = page(['volunteer', 'admin']);
		for (const v of p.views)
			for (const r of v.lead ?? []) {
				expect(['content', 'setup']).not.toContain(r.id);
				expect(r.href).not.toMatch(/^\/admin\/(switches|licensing|content)/);
			}
	});

	it('an admin gets all three teams, each led', () => {
		const p = page(['volunteer', 'admin']);
		expect(p.tabs.map((t) => t.id)).toEqual(['av', 'creative', 'worship']);
		for (const v of p.views) expect(v.lead?.length, v.team).toBeGreaterThan(0);
	});
});

describe('the pages that belong to no one team', () => {
	const menu = (roles: string[]) => page(roles as AnyRole[]).hub.map((r) => [r.label, r.href]);

	it('a leader has four lines: Needs you, Sign-ups, Reports and Hub settings', () => {
		for (const roles of [
			['volunteer', 'admin'],
			['volunteer', 'coordinator']
		])
			expect(menu(roles)).toEqual([
				['Needs you', '/admin'],
				['Sign-ups', '/admin/enquiries'],
				['Reports', '/admin/report'],
				['Hub settings', '/admin/all']
			]);
	});

	it('everyone else has only the lines that open for them', () => {
		expect(menu(['volunteer', 'creative:member', 'creative:lead'])).toEqual([
			['Needs you', '/admin'],
			['Sign-ups', '/admin/enquiries?team=creative'],
			['Reports', '/admin/report'],
			['Hub settings', '/admin/all']
		]);
		expect(menu(['guest', 'worshipLead', 'worship:lead'])).toEqual([
			['Sign-ups', '/admin/enquiries?view=band'],
			['Hub settings', '/admin/all']
		]);
		// Church staff start on their own overview, and have nothing to set up.
		expect(menu(['guest', 'viewer'])).toEqual([
			['Church overview', '/admin/staff'],
			['Reports', '/admin/report']
		]);
		expect(menu(['volunteer', 'editor'])).toEqual([['Hub settings', '/admin/all']]);
		expect(menu(['volunteer', 'av:member'])).toEqual([]);
	});

	it('everyone has their own details and settings there', () => {
		expect(page(['volunteer', 'av:member']).you.map((r) => r.href)).toContain('/my/details');
	});
});
