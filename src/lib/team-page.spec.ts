// The Team page's rows follow capabilities (src/lib/team-page.ts): a row a person may not open is
// not in the page data, a leader's section is only for the team they lead, and the counts say what
// they should. Placeholder people only.
import { describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { buildTeamPage, NO_COUNTS, teamRows, teamTabs, type TeamCounts } from './team-page.js';

const flags = { chatOn: true, youthOn: false, bandOn: true };
const counts: TeamCounts = {
	newsUnread: 2,
	people: 12,
	faults: 3,
	todos: 4,
	shoots: 1,
	learning: 5,
	enquiries: { av: 2, creative: 1, worship: 0 },
	requests: 2,
	socialReady: 1
};
const news = [
	{
		slug: 'a',
		title: 'Everyone',
		by: 'Sam',
		publishedAt: '2026-12-10T10:00:00Z',
		unread: true,
		audience: 'all'
	},
	{
		slug: 'b',
		title: 'Creative only',
		by: 'Pat',
		publishedAt: '2026-12-09T10:00:00Z',
		unread: false,
		audience: 'creative'
	},
	{
		slug: 'c',
		title: 'Band only',
		by: 'Jordan',
		publishedAt: '2026-12-08T10:00:00Z',
		unread: false,
		audience: 'worship'
	}
];
const page = (roles: AnyRole[]) => buildTeamPage({ roles, flags, counts, news });
const ids = (roles: AnyRole[], team: Parameters<typeof teamRows>[0]) =>
	teamRows(team, roles, flags, counts).map((r) => r.id);

describe('Team page tabs', () => {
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

describe('Team page rows follow capabilities', () => {
	it('an AV volunteer sees kit and chat first, never Creative places', () => {
		const rows = ids(['volunteer', 'av:member'], 'av');
		expect(rows[0]).toBe('chat');
		expect(rows).toContain('gear');
		expect(rows).toContain('people');
		expect(rows).not.toContain('shoots');
		expect(rows).not.toContain('social');
		expect(rows).not.toContain('brand');
	});

	it('chat is left out while chat is off', () => {
		const rows = teamRows('av', ['volunteer', 'av:member'], { ...flags, chatOn: false }, counts);
		expect(rows.map((r) => r.id)).not.toContain('chat');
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

	it('People opens the directory at its new address', () => {
		const row = teamRows('av', ['volunteer', 'av:member'], flags, counts).find(
			(r) => r.id === 'people'
		);
		expect(row?.href).toBe('/my/team/people');
	});
});

describe('Team page counts', () => {
	const rows = (roles: AnyRole[], team: Parameters<typeof teamRows>[0] = 'av') =>
		Object.fromEntries(teamRows(team, roles, flags, counts).map((r) => [r.id, r]));

	it('says what is open, in words', () => {
		const r = rows(['volunteer', 'admin']);
		expect(r.news).toBeUndefined(); // News is its own block, never a second row
		expect(r.requests.value).toBe('2 open');
		expect(r.gear.value).toBe('3 open faults');
		expect(r.todos.value).toBe('4 open');
		expect(r.people.value).toBe('12 on the rota');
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
		const people = av.lead?.find((r) => r.id === 'people');
		expect(people?.value).toBe('2 new enquiries');
		const creative = p.views.find((v) => v.team === 'creative')!;
		expect(creative.lead?.find((r) => r.id === 'people')?.value).toBe('1 new enquiry');
		expect(av.lead?.find((r) => r.id === 'academy')?.value).toBe('5 learning');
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

describe('Team news column', () => {
	it('shows everyone posts and the team posts, not another team', () => {
		const p = page(['volunteer', 'av:member', 'creative:member']);
		const av = p.views.find((v) => v.team === 'av')!;
		const creative = p.views.find((v) => v.team === 'creative')!;
		expect(av.news.map((n) => n.slug)).toEqual(['a']);
		expect(creative.news.map((n) => n.slug)).toEqual(['a', 'b']);
	});

	it('the band tab points at the band news page', () => {
		const p = page(['volunteer', 'worship:member']);
		const band = p.views.find((v) => v.team === 'worship')!;
		expect(band.newsHref).toBe('/worship-team/news');
		expect(band.news[0].href).toBe('/worship-team/news/a');
	});
});
