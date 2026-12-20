// A team made in the hub on Tools and settings (slice 9 of docs/TEAMS-AS-DATA-AUDIT.md): a member sees
// its tab, its rows are only what its features give, and its leader sees "Leading this team" for
// what exists for such a team today. Placeholder team `x` ("Hosts") and placeholder people only.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { currentTeamFeatureRows, setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { teamRolesFor, teamsFor } from '#lib/teams.js';
import { buildToolsPage, NO_COUNTS, teamTabs } from './tools-page.js';

const flags = { chatOn: true, youthOn: false, bandOn: true };
const page = (roles: AnyRole[], f = flags) =>
	buildToolsPage({ roles, flags: f, counts: NO_COUNTS });
const view = (roles: AnyRole[], team = 'x') => page(roles).views.find((v) => v.team === team)!;
const rowIds = (roles: AnyRole[]) => view(roles).rows.map((r) => r.id);
const BASE = [
	{ team: 'x', feature: 'base' },
	{ team: 'x', feature: 'seats' }
];

beforeEach(() => {
	setTeamNames([{ key: 'x', name: 'Hosts', workspaceName: 'Hosts and greeters' }]);
	setTeamFeatures(BASE);
});
afterEach(() => {
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('a team made in the hub: its tab', () => {
	it('a member off the rota has the one team, named, with no tab strip', () => {
		const p = page(['guest', 'x:member']);
		expect(p.tabs).toEqual([]);
		expect(p.views.map((v) => [v.team, v.label])).toEqual([['x', 'Hosts and greeters']]);
	});

	it('a volunteer on AV and in team x gets both as tabs, AV first', () => {
		const p = page(['volunteer', 'av:member', 'x:member']);
		expect(p.tabs).toEqual([
			{ id: 'av', label: 'AV Team' },
			{ id: 'x', label: 'Hosts and greeters' }
		]);
	});

	it('falls back to the short name when there is no switcher name', () => {
		setTeamNames([{ key: 'x', name: 'Hosts', workspaceName: '' }]);
		expect(teamTabs(['guest', 'x:member'])).toEqual(['x']);
		expect(page(['guest', 'x:member']).views[0].label).toBe('Hosts');
	});

	it('a retired team has no tab (its roles read as no role)', () => {
		setTeamNames([{ key: 'x', name: 'Hosts', workspaceName: '', retired: true }]);
		expect(teamTabs(['guest', 'x:member'])).toEqual([]);
	});

	it('a stored row for a team made later becomes a role at sign-in', () => {
		const m = teamsFor({
			rota: '',
			stored: [{ team: 'x', level: 'lead' }],
			training: null,
			services: [],
			today: '2026-12-15'
		});
		expect(m.map((x) => [x.team, x.level])).toEqual([['x', 'lead']]);
		expect(teamRolesFor(m, { youthOn: false }).sort()).toEqual(['x:lead', 'x:member']);
	});
});

describe('the browser reads the same features as the server', () => {
	it('hands over exactly the rows now in force, and an empty list puts the defaults back', () => {
		expect(currentTeamFeatureRows()).toEqual(BASE);
		setTeamFeatures(null);
		expect(currentTeamFeatureRows()).toEqual([]);
	});
});

describe('a team made in the hub: rows only with the feature', () => {
	it('base gives Galleries, and nothing of the other teams', () => {
		expect(rowIds(['guest', 'x:member'])).toEqual(['galleries']);
	});

	it('Shoots, Social, Brand kit and Gear appear only when the team has those features', () => {
		const roles: AnyRole[] = ['guest', 'x:member'];
		for (const [feature, id] of [
			['shoots', 'shoots'],
			['social', 'social'],
			['studio', 'brand'],
			['booth', 'gear']
		] as const) {
			expect(rowIds(roles), `no ${id} before`).not.toContain(id);
			setTeamFeatures([...BASE, { team: 'x', feature }]);
			expect(rowIds(roles), `${id} with ${feature}`).toContain(id);
			setTeamFeatures(BASE);
		}
	});

	it('a team with no base has no Galleries', () => {
		setTeamFeatures([{ team: 'x', feature: 'seats' }]);
		const v = view(['guest', 'x:member']);
		expect(v.rows).toEqual([]);
	});

	it('another team’s features never reach it: a Creative member sees no Creative rows on x', () => {
		const v = view(['volunteer', 'av:member', 'creative:member', 'x:member']);
		expect(v.rows.map((r) => r.id)).toEqual(['galleries']);
		const c = view(['volunteer', 'av:member', 'creative:member', 'x:member'], 'creative');
		expect(c.rows.map((r) => r.id)).toContain('shoots');
	});
});

describe('a team made in the hub: Leading this team', () => {
	it('a member has none', () => {
		expect(view(['guest', 'x:member']).lead).toBeNull();
	});

	it('its leader has Team news, Events and Your team, and no desk of AV or Creative', () => {
		const lead = view(['guest', 'x:lead', 'x:member']).lead!;
		expect(lead.map((r) => [r.label, r.href])).toEqual([
			['Team news', '/my/news?manage=1'],
			['Events', '/my/events?tab=manage'],
			['Your team', '/admin/people/roles?view=team']
		]);
	});

	it('a leader of AV does not lead x', () => {
		expect(view(['volunteer', 'av:member', 'coordinator', 'x:member']).lead).toBeNull();
	});

	it('an admin in the team sees the team’s own list, not the whole hub’s', () => {
		const lead = view(['volunteer', 'admin', 'x:member']).lead!;
		expect(lead.map((r) => r.label)).toEqual(['Team news', 'Events', 'Your team']);
	});
});
