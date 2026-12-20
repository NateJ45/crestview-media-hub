// Which parts of the hub each team has, and what a member or leader of a team with that part may do
// (docs/TEAMS-AS-DATA-AUDIT.md Part 3, slice 4). Pure, no database: `can()` reads it, so a button and
// its guard still agree. The rows come from the `team_features` table (migration 0238) and make
// themselves current with `setTeamFeatures`; the code defaults below are today's four teams.
//
// A team that is not in the table and not in the defaults has NO features, so a team that fails to
// load gives no extra access (it fails closed).
//
// The legacy rows in CAPABILITIES (`creative:lead` and the like) still decide for the four known
// teams, so nothing a person holds today moves. `team-features.spec.ts` proves that each known team's
// features grant exactly what its legacy rows grant. A team added later (slice 8) is decided here only.

import type { Capability } from '#lib/capabilities.js';

/** One grant: what a member of a team with the feature may do, and what its leader may do. */
interface Grant {
	member?: readonly Capability[];
	lead?: readonly Capability[];
}

/** The parts a team can have. `base` is a bundle of four (see BUNDLES); the rest are single. */
export const FEATURES = [
	'base',
	'seats',
	'swaps',
	'services',
	'shared',
	'core',
	'teamdesk',
	'ownteam',
	'chatmod',
	'booth',
	'live',
	'worshiphome',
	'band',
	'bandview',
	'choir',
	'orders',
	'shoots',
	'studio',
	'social',
	'youth'
] as const;
export type Feature = (typeof FEATURES)[number];
export const isFeature = (v: unknown): v is Feature => FEATURES.includes(v as Feature);

/** A feature that stands for several. A new team is given `base` and `seats`. */
const BUNDLES: Partial<Record<Feature, readonly Feature[]>> = {
	base: ['shared', 'core', 'teamdesk', 'ownteam'],
	seats: ['swaps', 'services']
};

const GRANTS: Record<Exclude<Feature, 'base' | 'seats'>, Grant> = {
	// What every team that is a member of the hub reads: the services and galleries.
	shared: {
		member: ['service.read', 'galleries.read'],
		lead: ['service.read', 'galleries.read']
	},
	// The everyday team area: chat, directory, news, to-dos, guides, Academy, requests.
	core: {
		member: [
			'academy.guest',
			'guides.read',
			'requests.send',
			'chat.read',
			'chat.post',
			'chat.react',
			'chat.voice',
			'chat.ai',
			'team.directory',
			'news.read',
			'insights.read',
			'todos.read',
			'notices.read',
			'tours.use'
		],
		lead: [
			'academy.guest',
			'guides.read',
			'requests.send',
			'chat.read',
			'chat.post',
			'chat.react',
			'chat.voice',
			'chat.ai',
			'team.directory',
			'news.read',
			'insights.read',
			'todos.read',
			'notices.read',
			'tours.use'
		]
	},
	// A leader opens the leaders' area and looks after their own team's people.
	teamdesk: { lead: ['admin.enter', 'teams.lead'] },
	// A leader writes their own team's news and events (every action re-checks the team).
	ownteam: { lead: ['content.list', 'news.write', 'events.manage'] },
	// Reading and moderating every chat room: not given to a team added later (audit question 1).
	chatmod: { lead: ['chat.rooms.manage', 'chat.moderate', 'chat.oversee'] },
	// A seat rota is these two: swaps, and a leader opens Rota setup to change their own jobs.
	swaps: { member: ['swaps.use'], lead: ['swaps.use'] },
	services: { lead: ['services.read', 'services.edit'] },
	booth: {
		member: ['checklists.use', 'gear.read', 'faults.report', 'booth.status']
	},
	live: { member: ['live.follow'], lead: ['live.follow'] },
	worshiphome: {
		member: ['worship.enter', 'worship.read', 'music.read', 'feedback.send', 'library.read'],
		lead: ['worship.enter', 'worship.read', 'music.read', 'feedback.send', 'library.read']
	},
	band: {
		member: ['band.read'],
		lead: ['band.read', 'band.manage', 'band.people', 'band.enquiries']
	},
	bandview: { lead: ['band.read'] },
	choir: { lead: ['choir.manage'] },
	orders: {
		lead: ['order.edit', 'courses.review', 'worship.desk', 'worship.guides', 'worship.manage']
	},
	shoots: {
		member: ['shoots.read', 'shoots.claim'],
		lead: ['shoots.read', 'shoots.claim', 'shoots.manage']
	},
	studio: {
		member: ['courses.creative', 'prep.read', 'loop.view', 'brand.read'],
		lead: [
			'courses.creative',
			'prep.read',
			'loop.view',
			'brand.read',
			'prep.manage',
			'loop.manage',
			'brand.edit',
			'galleries.manage',
			'requests.manage',
			'fieldcards.edit'
		]
	},
	social: {
		member: ['social.read', 'reviews.read'],
		lead: ['social.read', 'reviews.read', 'social.manage', 'reviews.approve', 'clips.approve']
	},
	youth: {
		member: ['social.youth.make', 'notices.read', 'tours.use'],
		lead: [
			'social.youth.make',
			'social.youth.approve',
			'social.youth.oversee',
			'notices.read',
			'tours.use'
		]
	}
};

/** Today's four teams: the code default behind every row of `team_features`. */
export const DEFAULT_TEAM_FEATURES: Readonly<Record<string, readonly Feature[]>> = {
	av: ['shared', 'booth', 'live', 'seats'],
	creative: ['base', 'chatmod', 'seats', 'bandview', 'shoots', 'studio', 'social'],
	worship: ['base', 'chatmod', 'live', 'worshiphome', 'band', 'choir', 'orders', 'services'],
	youth: ['youth', 'teamdesk']
};

/** What a team made in the hub starts with (audit "The features"). */
export const NEW_TEAM_FEATURES: readonly Feature[] = ['base', 'seats'];

export interface TeamFeatureRow {
	team: string;
	feature: string;
}

let loaded: ReadonlyMap<string, ReadonlySet<Feature>> | null = null;

/**
 * Make these rows current. A team with rows reads exactly them; a team with none keeps its code
 * default (the four known teams) or has no features (any other). Null puts the defaults back.
 */
export function setTeamFeatures(rows: readonly TeamFeatureRow[] | null | undefined): void {
	if (!rows || rows.length === 0) {
		loaded = null;
		return;
	}
	const m = new Map<string, Set<Feature>>();
	for (const r of rows) {
		if (!isFeature(r.feature)) continue;
		if (!m.has(r.team)) m.set(r.team, new Set());
		m.get(r.team)!.add(r.feature);
	}
	loaded = m;
}

/** The rows now in force, for the layout to hand to the browser (empty: the code defaults apply). */
export function currentTeamFeatureRows(): TeamFeatureRow[] {
	const out: TeamFeatureRow[] = [];
	for (const [team, set] of loaded ?? []) for (const feature of set) out.push({ team, feature });
	return out;
}

/** The features of a team now in force. Unknown and unloaded: none. */
export function featuresOf(team: string): readonly Feature[] {
	const own = loaded?.get(team);
	if (own) return [...own];
	return Object.hasOwn(DEFAULT_TEAM_FEATURES, team) ? DEFAULT_TEAM_FEATURES[team] : [];
}

type Atom = Exclude<Feature, 'base' | 'seats'>;
const atoms = (f: Feature): Atom[] => (BUNDLES[f] ?? [f]) as Atom[];

/** Teams that had a leader desk before teams were data: their `lead` rows need no feature. */
const LEGACY_LEAD_TEAMS = ['av', 'creative', 'worship'];
/**
 * May a lead of this team be asked the `lead` rows (rota, enquiries, health, under 18s...)? The
 * known teams always; a team made later only while it has a seat rota (`seats`), so one that fails
 * to load answers no.
 */
export const leadsSeats = (team: string): boolean =>
	LEGACY_LEAD_TEAMS.includes(team) || featuresOf(team).includes('seats');

/** What one part gives a team added in the hub: to its members, and (with those) to its leader. */
export function grantsOf(f: Feature): Set<Capability> {
	return new Set(atoms(f).flatMap((a) => [...(GRANTS[a].member ?? []), ...(GRANTS[a].lead ?? [])]));
}

/**
 * What a member or leader of this team may do through its features. The leader of a team added in the
 * hub holds whatever its members do as well (a part such as `booth` names only members, because AV's
 * leaders get it from their own rows); the four first teams read exactly what is written above.
 */
export function featureCapabilities(team: string, level: 'member' | 'lead'): Set<Capability> {
	const out = new Set<Capability>();
	const levels: readonly ('member' | 'lead')[] =
		level === 'lead' && !Object.hasOwn(DEFAULT_TEAM_FEATURES, team) ? ['member', 'lead'] : [level];
	for (const f of featuresOf(team))
		for (const a of atoms(f))
			for (const l of levels) for (const c of GRANTS[a][l] ?? []) out.add(c);
	return out;
}

const TEAM_ROLE = /^([a-z][a-z0-9-]*):(member|lead)$/;

/** Does one of these roles reach the capability through a team's features? */
export function featureAllows(roles: readonly string[], capability: Capability): boolean {
	for (const r of roles) {
		const m = TEAM_ROLE.exec(r);
		if (!m) continue;
		if (featureCapabilities(m[1], m[2] as 'member' | 'lead').has(capability)) return true;
	}
	return false;
}
