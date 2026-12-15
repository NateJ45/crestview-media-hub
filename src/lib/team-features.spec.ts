// Slice 4 of docs/TEAMS-AS-DATA-AUDIT.md: features and permissions. (1) For each known team the
// features grant exactly what its legacy CAPABILITIES rows grant. (2) A made-up team `x` with `base`
// and `seats`: its leader and member are the Creative ones outside Creative's own features, and they
// get nothing scoped to AV or Creative. (3) The pages the audit names, one by one.
import { afterEach, describe, expect, it } from 'vitest';
import {
	CAPABILITIES,
	CAPABILITY_NAMES,
	can,
	mayLead,
	type AnyRole,
	type Capability
} from '#lib/capabilities.js';
import {
	DEFAULT_TEAM_FEATURES,
	NEW_TEAM_FEATURES,
	featureCapabilities,
	featuresOf,
	setTeamFeatures
} from '#lib/team-features.js';
import { memoryD1 } from './server/d1-sqlite.testutil';
import { loadTeamFeatures } from './server/teams-db';
import { newsAudiencesFor } from '#lib/worship-access.js';

const asX = (level: 'member' | 'lead') => [`x:${level}` as AnyRole];
const held = (roles: AnyRole[], team?: string) =>
	CAPABILITY_NAMES.filter((c) => can(roles, c, team));
const rowsFor = (team: string, level: string) =>
	CAPABILITY_NAMES.filter((c) =>
		(CAPABILITIES[c] as readonly string[]).includes(`${team}:${level}`)
	);

function giveX(features = NEW_TEAM_FEATURES) {
	setTeamFeatures([
		...Object.entries(DEFAULT_TEAM_FEATURES).flatMap(([team, fs]) =>
			fs.map((feature) => ({ team, feature }))
		),
		...features.map((feature) => ({ team: 'x', feature }))
	]);
}
afterEach(() => setTeamFeatures(null));

describe('the features of the four known teams', () => {
	for (const team of ['av', 'creative', 'worship', 'youth'] as const) {
		for (const level of ['member', 'lead'] as const) {
			if (team === 'av' && level === 'lead') continue; // derived from the base role, never stored
			it(`${team}:${level} reaches through its features what its legacy rows say`, () => {
				const legacy = new Set(rowsFor(team, level));
				const viaFeatures = featureCapabilities(team, level);
				// What the legacy rows do not name, a `lead`/`leader` word gives (services for a Creative lead).
				const word = (c: Capability) =>
					can([`${team}:${level}` as AnyRole], c, team) && !legacy.has(c);
				for (const c of legacy)
					expect(viaFeatures.has(c), `${team}:${level} lacks ${c}`).toBe(true);
				for (const c of viaFeatures)
					expect(legacy.has(c) || word(c), `${team}:${level} gains ${c}`).toBe(true);
			});
		}
	}

	it('AV has no leader of its own in features: what its derived lead gains, a coordinator holds', () => {
		for (const c of featureCapabilities('av', 'lead'))
			expect(can(['coordinator'], c), c).toBe(true);
	});

	it('the table seeds exactly the code defaults', async () => {
		const db = memoryD1();
		await loadTeamFeatures(db);
		for (const [team, fs] of Object.entries(DEFAULT_TEAM_FEATURES))
			expect([...featuresOf(team)].sort(), team).toEqual([...fs].sort());
		const { results } = await db.prepare(`SELECT team FROM team_features`).all<{ team: string }>();
		expect(results.length).toBe(Object.values(DEFAULT_TEAM_FEATURES).flat().length);
	});

	it('an empty or unreadable table keeps the defaults, and an unknown team has nothing', () => {
		setTeamFeatures([]);
		expect(featuresOf('creative')).toEqual(DEFAULT_TEAM_FEATURES.creative);
		expect(featuresOf('nope')).toEqual([]);
		expect(held(['nope:lead' as AnyRole])).toEqual([]);
	});
});

describe('a team made later (x) with base and seats', () => {
	it('its member holds what a Creative member holds outside Creative features, and no more', () => {
		giveX();
		const x = held(asX('member'));
		const creative = held(['creative:member']);
		for (const c of x) expect(creative, `x member has ${c}`).toContain(c);
		const creativeOnly = [...featureCapabilities('creative', 'member')].filter(
			(c) => !x.includes(c)
		);
		// Only Creative's own parts are missing.
		const parts = new Set<Capability>();
		for (const f of ['shoots', 'studio', 'social'] as const) {
			setTeamFeatures([{ team: 'p', feature: f }]);
			featureCapabilities('p', 'member').forEach((c) => parts.add(c));
		}
		giveX();
		for (const c of creativeOnly) expect(parts.has(c), `${c} is not a Creative part`).toBe(true);
		expect(x).toContain('swaps.use');
		expect(x).toContain('chat.post');
	});

	it('its leader holds the Creative leader outside Creative parts, plus its own team asked by name', () => {
		giveX();
		const lead = asX('lead');
		const own = held(lead, 'x');
		expect(own).toContain('jobs.manage');
		expect(own).toContain('team.news');
		expect(own).toContain('rota.edit');
		expect(own).toContain('swaps.approve');
		expect(own).toContain('enquiries.read');
		// Never a Creative or AV part.
		for (const c of [
			'shoots.manage',
			'social.manage',
			'brand.edit',
			'prep.manage',
			'gear.manage'
		]) {
			expect(own, c).not.toContain(c);
		}
		// Audit question 1: no publishing, no moderating every room.
		for (const c of [
			'pages.edit',
			'pages.publish',
			'guides.edit',
			'guides.publish',
			'media.upload',
			'chat.moderate',
			'chat.oversee',
			'chat.rooms.manage'
		])
			expect(own, c).not.toContain(c);
		// Everything it holds, the Creative leader holds when asked for Creative.
		const creative = held(['creative:lead'], 'creative');
		const extra = own.filter((c) => !creative.includes(c));
		expect(extra).toEqual([]);
	});

	it('names no team it should not: asked for av or creative, an x leader holds nothing scoped', () => {
		giveX();
		const lead = asX('lead');
		const bare = held(lead); // no team named: reads as AV
		const forAv = held(lead, 'av');
		const forCreative = held(lead, 'creative');
		for (const set of [forAv, forCreative]) {
			for (const c of CAPABILITY_NAMES) {
				const row = CAPABILITIES[c] as readonly string[];
				if (row.includes('lead') && !row.includes('leader') && !set.includes(c)) continue;
			}
		}
		// The scoped rows (`lead`): an x leader holds none of them for AV or Creative.
		const scoped = CAPABILITY_NAMES.filter((c) =>
			(CAPABILITIES[c] as readonly string[]).includes('lead')
		);
		for (const c of scoped) {
			if (c === 'jobs.manage' || c === 'team.news') continue;
			expect(forAv, `av ${c}`).not.toContain(c);
			expect(forCreative, `creative ${c}`).not.toContain(c);
			expect(bare, `bare ${c}`).not.toContain(c);
		}
		expect(can(lead, 'jobs.manage', 'av')).toBe(false);
		expect(can(lead, 'jobs.manage', 'creative')).toBe(false);
		expect(can(lead, 'jobs.manage', 'worship')).toBe(false);
		expect(can(lead, 'team.news', 'creative')).toBe(false);
		expect(mayLead(lead, 'av')).toBe(false);
		expect(mayLead(lead, 'creative')).toBe(false);
		expect(mayLead(lead, 'x')).toBe(true);
		expect(mayLead(['creative:lead'], 'x')).toBe(false);
	});

	it('without its rows in the table an x leader holds nothing (fails closed)', () => {
		setTeamFeatures(null);
		expect(held(asX('lead'), 'x')).toEqual(['jobs.manage', 'team.news'].filter(() => false));
	});

	it('adding a feature to x gives exactly that feature', () => {
		giveX([...NEW_TEAM_FEATURES, 'shoots']);
		const m = held(asX('member'));
		expect(m).toContain('shoots.read');
		expect(m).not.toContain('social.read');
		expect(held(asX('lead'), 'x')).toContain('shoots.manage');
	});

	it('only a leader of x writes x news; the other teams stay as they were', () => {
		giveX();
		expect(can(asX('lead'), 'team.news', 'x')).toBe(true);
		expect(can(asX('member'), 'team.news', 'x')).toBe(false);
		expect(can(['creative:lead'], 'team.news', 'creative')).toBe(true);
		expect(can(['creative:lead'], 'team.news', 'worship')).toBe(false);
		expect(can(['worship:lead'], 'team.news', 'worship')).toBe(true);
		expect(newsAudiencesFor(['worship:lead'])).toEqual(['worship']);
		expect(newsAudiencesFor(['creative:lead'])).toEqual(['creative']);
		expect(newsAudiencesFor(['coordinator'])).toBeNull();
	});
});

// The audit's named risk: a leader check that passes the right team must also filter rows to that
// team. The three private lists, page by page, with what each asks `can` and what it passes.
describe('private pages: a team x leader sees none of another team’s rows', () => {
	const PAGES: { page: string; cap: Capability; team: 'av' | 'creative' | undefined }[] = [
		{ page: '/admin/enquiries (AV board)', cap: 'enquiries.read', team: 'av' },
		{ page: '/admin/creative/enquiries', cap: 'enquiries.read', team: 'creative' },
		{ page: '/admin/creative (desk enquiries)', cap: 'enquiries.read', team: 'creative' },
		{ page: '/admin/people (enquiry link)', cap: 'enquiries.read', team: 'av' },
		{ page: '/admin/health', cap: 'health.read', team: undefined },
		{ page: '/admin/creative/health', cap: 'health.read', team: 'creative' },
		{ page: '/admin/people/under-18', cap: 'minors.read', team: undefined },
		{ page: '/admin people lists and the rail (under 18s)', cap: 'minors.read', team: undefined },
		{ page: '/admin/media upload and review (minors)', cap: 'minors.read', team: undefined },
		{ page: '/my/team leader counts', cap: 'enquiries.read', team: undefined }
	];
	for (const p of PAGES) {
		it(`${p.page}: refused to an x leader as the page asks it`, () => {
			giveX();
			expect(can(asX('lead'), p.cap, p.team)).toBe(false);
			expect(can(asX('member'), p.cap, p.team)).toBe(false);
		});
	}
});
