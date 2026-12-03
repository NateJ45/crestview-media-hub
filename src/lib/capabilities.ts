// Who may do what: the one capability map. Shared by server guards (#lib/server/guards.ts)
// and components (navigation, edit buttons), so a button never shows for a 403.

import { isTeamRole, teamRoleLabel, type TeamRole } from '#lib/teams.js';

/** Base roles: from the Roster (volunteer), Setup C10 (coordinator), ADMIN_EMAILS (admin).
 *  guest = signed in only because of a grant (church staff or an editor off the rota): no
 *  Sundays, no team area; every capability comes from the grant. */
export type Role = 'guest' | 'volunteer' | 'coordinator' | 'admin';

// The base role (volunteer, coordinator, admin) comes from the Sheet and ADMIN_EMAILS as
// before. Admins may grant two more in D1 (role_grants, src/lib/server/role-grants.ts):
// editor (writes and publishes content, no rota) and viewer (church staff: reads the report
// and the guides). Grants only ever add; they never take away what the Sheet gives.

// Two more are for the worship team (README "Worship team"): worship (band and singers: read
// the AV side, the worship news, the Band and booth guides and course) and worshipLead (the
// same, plus posts worship news and edits the worship guides).

// One more is for the Creative team (README "Social desk"): creativeLead, the person who posts
// to Instagram and Facebook (marks Posted, moves weeks, edits the social lists). They need not
// be a coordinator; the grant opens the coordinator frame only for the social lists.

// Teams (docs/TEAMS-PLAN.md, src/lib/teams.ts): seven team roles of the form team:level ride beside
// the base and grant roles. Each old grant string in a row below has its team role next to it
// (worship to worship:member, creativeLead to creative:lead and so on); derived av:member and
// creative:member appear in no row yet. The old strings leave the map once the rows have moved.

// Two more are for the youth account on the social desk (README "Social desk", youth account):
// youthCreator (students: make posts, ask for a check) and youthApprover (adults: approve,
// mark Posted, take down). They exist only while the hub setting "Youth account" is on.

export type GrantRole =
	| 'editor'
	| 'viewer'
	| 'worship'
	| 'worshipLead'
	| 'creativeLead'
	| 'youthCreator'
	| 'youthApprover';
export type AnyRole = Role | GrantRole | TeamRole;
export const GRANT_ROLES: readonly GrantRole[] = [
	'editor',
	'viewer',
	'worship',
	'worshipLead',
	'creativeLead',
	'youthCreator',
	'youthApprover'
];

/** The grant roles that exist only while the youth account switch is on. */
export const YOUTH_GRANT_ROLES: readonly GrantRole[] = ['youthCreator', 'youthApprover'];
export const isYouthGrantRole = (v: unknown): boolean => YOUTH_GRANT_ROLES.includes(v as GrantRole);

export function isGrantRole(v: unknown): v is GrantRole {
	return GRANT_ROLES.includes(v as GrantRole);
}

/** What each capability needs. Every layout, load and action asks `can`, never the role. */
export const CAPABILITIES = {
	/** The team area (My Sundays and its pages): people with Sundays, not church staff off the rota. */
	'team.enter': ['volunteer', 'coordinator', 'admin'],
	/** Enter the coordinator area at all (its frame and sub-navigation). */
	'admin.enter': [
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:lead',
		'youthApprover',
		'youth:lead'
	],
	/** The Worship workspace (/worship): the worship team, plus coordinators and admins. */
	'worship.enter': [
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead',
		'coordinator',
		'admin'
	],
	/**
	 * The Academy for people off the rota (the team layout's allow list): the worship team and the
	 * Creative team. The youth roles are not here: a teen's Academy opens through social.youth.make
	 * and only while the youth switch is on, and only the youth social courses (courseVisibleTo).
	 */
	'academy.guest': [
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:member',
		'creative:lead'
	],
	/** The Creative team's courses (photo, video, social) for someone off the rota. Not youth social. */
	'courses.creative': ['creativeLead', 'creative:member', 'creative:lead'],
	/** Rota pages: overview, schedule, roster, training, Sheet checklists, setup, draft, logs, emails. */
	'rota.read': ['coordinator', 'admin'],
	/** Anything written to the Sheet. */
	'rota.edit': ['coordinator', 'admin'],
	/** Add people to the Roster and change their status, last date, email, services and monthly limit (contract 1.8). Never phones. */
	'roster.edit': ['coordinator', 'admin'],
	/** Change the services' names and times, the swap date, and add a special service (contract 1.8). Never the coordinators. */
	'setup.edit': ['coordinator', 'admin'],
	/** The "Try a Sunday" enquiries (real contact details). */
	'enquiries.read': ['coordinator', 'admin'],
	'report.read': ['coordinator', 'admin', 'viewer'],
	/** Rota health (/admin/health): each person's load, the goal and decisions. Not church staff. */
	'health.read': ['coordinator', 'admin'],
	/** The church-staff overview (/admin/staff): this Sunday, gaps, training, counts. Read only. */
	'staff.overview': ['coordinator', 'admin', 'viewer'],
	'guides.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:lead'
	],
	'guides.edit': ['coordinator', 'admin', 'editor'],
	'guides.publish': ['coordinator', 'admin', 'editor'],
	'checklists.edit': ['coordinator', 'admin', 'editor'],
	'settings.edit': ['coordinator', 'admin', 'editor'],
	/** The usual order of service (kind order, /admin/content/order): coordinators, editors and the worship leader. */
	'order.edit': ['coordinator', 'admin', 'editor', 'worshipLead', 'worship:lead'],
	'pages.edit': ['coordinator', 'admin', 'editor'],
	/** The All content list (/admin/content): each row shows only what the reader may edit. */
	'content.list': [
		'coordinator',
		'admin',
		'editor',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:lead'
	],
	'pages.publish': ['coordinator', 'admin', 'editor'],
	/** Publish the home page (the front door): admins only. */
	'pages.publish.home': ['admin'],
	'media.upload': ['coordinator', 'admin', 'editor'],
	/** Write and publish the learning paths (one per job). Signing off a Sunday step is rota.edit. */
	'training.edit': ['coordinator', 'admin', 'editor'],
	/** Write the glossary: the words with a dotted underline and their short meanings. */
	'glossary.edit': ['coordinator', 'admin', 'editor'],
	/**
	 * Check course questions and their answers (/admin/courses/review). Worship leaders may do it
	 * for worship-team courses only; every load and action also checks the course itself.
	 */
	'courses.review': ['coordinator', 'admin', 'editor', 'worshipLead', 'worship:lead'],
	/** This week's worship documents (orders of worship, blocking chart): the team and church staff. */
	'worship.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead'
	],
	/**
	 * Switch the AI reader for worship orders on or off (/admin/worship; server/worship-ai.ts).
	 * Its own switch: nothing to do with the search AI features (search.ai).
	 */
	'worship.ai': ['admin'],
	/**
	 * Post, edit and archive news for the worship audience only. The wider news.edit holders
	 * (editors too) pass the route check as well. Every action also checks the item itself.
	 */
	'worship.news': ['worshipLead', 'worship:lead', 'coordinator', 'admin', 'editor'],
	/**
	 * Create, edit, publish, move and archive guides in the `worship` area only. The wider
	 * guides.edit holders pass the route check too. Every action also checks the guide itself.
	 */
	'worship.guides': ['worshipLead', 'worship:lead', 'coordinator', 'admin', 'editor'],
	/** Archive, move or read again a worship document that came in wrong. */
	'worship.manage': ['coordinator', 'admin'],
	/** Post, change and archive Team news (/admin/news). */
	'news.edit': ['coordinator', 'admin', 'editor'],
	/** Change the words of the short emails and see their send history (/admin/emails). */
	'emails.edit': ['coordinator', 'admin'],
	/** The Creative team's shoot board (/my/shoots): see shoots, claim a spot, say you uploaded. */
	'shoots.read': ['volunteer', 'coordinator', 'admin', 'creativeLead', 'creative:lead'],
	/** Post, edit and archive shoots (/admin/shoots). */
	'shoots.manage': ['coordinator', 'admin', 'creativeLead', 'creative:lead'],
	// The social desk (README "Social desk"). Never the worship-only roles; church staff only
	// for the preacher's OK on a sermon clip (a later piece of docs/SOCIAL-PLAN.md).
	/** The week planner (/my/social): see the board, add ideas, make posts, tick checklists. */
	'social.read': ['volunteer', 'coordinator', 'admin', 'creativeLead', 'creative:lead'],
	/** Mark Posted, move a post to next week, archive one, edit the social lists. */
	'social.manage': ['coordinator', 'admin', 'creativeLead', 'creative:lead'],
	// The youth account (README "Social desk"): only while the hub setting is on, and never
	// the worship-only roles or church staff. The youth grants open nothing else.
	/** The Youth board: add ideas, "I'll make it", captions, checklists, "Ask for a check". */
	'social.youth.make': [
		'youthCreator',
		'youth:member',
		'youthApprover',
		'youth:lead',
		'coordinator',
		'admin'
	],
	/** Approve (Ready to post), "Needs a change", Posted, Taken down, carry, archive, edit the youth lists. */
	'social.youth.approve': ['youthApprover', 'youth:lead', 'admin'],
	/**
	 * See the youth OK-to-post list and write the end-of-term review (/my/social/ok-list,
	 * /my/social/term). Changing the list is social.youth.approve. Never a youth creator.
	 */
	'social.youth.oversee': ['youthApprover', 'youth:lead', 'coordinator', 'admin'],
	/** Give the preacher's OK on a sermon clip (not used yet: the clip picker comes later). */
	'clips.approve': ['coordinator', 'admin', 'creativeLead', 'creative:lead', 'viewer'],
	/** The team directory (/my/team), member profiles and their pictures: the team only. */
	'team.directory': ['volunteer', 'coordinator', 'admin'],
	/** Hide a member's picture or words (archive style, audited), or show them again. */
	'profiles.moderate': ['coordinator', 'admin'],
	/**
	 * The notification centre (the bell and /my/for-you): everyone with a place to be told about.
	 * Each kind of notification then names its own capability (src/lib/server/for-you.ts).
	 */
	'notices.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:member',
		'creative:lead',
		'youthCreator',
		'youth:member',
		'youthApprover',
		'youth:lead'
	],
	/** Turn notifications to phones off, to a test phone or on, and send a test (/admin/switches). */
	'push.manage': ['admin'],
	/** Post, change and archive team meetings and rehearsals (/admin/meetings). */
	'meetings.edit': ['coordinator', 'admin'],
	/** Write and publish the First Sunday pack (/admin/first-sunday). */
	'firstSunday.edit': ['coordinator', 'admin', 'editor'],
	/** Plan someone's first Sunday and buddy, see New people and their "How was it?". */
	'newcomers.manage': ['coordinator', 'admin'],
	/** Send feedback about the hub. Not the worship-only roles. */
	'feedback.send': ['volunteer', 'coordinator', 'admin', 'editor', 'viewer'],
	/** Read and sort feedback (/admin/feedback). */
	'feedback.triage': ['coordinator', 'admin'],
	// Gear, faults and panic cards (README). Never the worship-only roles.
	/** The equipment list and the "Something's wrong" cards (/my/gear, /my/help, /g/<id>). */
	'gear.read': ['volunteer', 'coordinator', 'admin'],
	/** Report a fault on an item or from a help card. */
	'faults.report': ['volunteer', 'coordinator', 'admin'],
	/** Add, change and archive gear, its private notes and stickers (/admin/gear). */
	'gear.manage': ['coordinator', 'admin'],
	/** The fault list: who reported what, states and archive (/admin/faults). */
	'faults.manage': ['coordinator', 'admin'],
	/** Write the "Something's wrong" cards (/admin/panic). */
	'panic.edit': ['coordinator', 'admin'],
	// The document library (README "Document library"). Never the worship-only roles.
	/** Browse, open and search the team's documents and manuals (/wiki/library). */
	'library.read': ['volunteer', 'coordinator', 'admin'],
	/** Add, change and archive documents, and see the coordinator-only ones. */
	'library.manage': ['coordinator', 'admin'],
	/** Search words, searches that found nothing, "reindex everything" (docs/SEARCH.md). */
	'search.manage': ['coordinator', 'admin'],
	/** Turn the search's AI features on or off (they can cost money). */
	'search.ai': ['admin'],
	// Live Sunday mode (README). Following is the team and the worship team; only coordinators
	// and admins call: start, standby, go, back, jump, take over, end, and the show report.
	'live.follow': [
		'volunteer',
		'coordinator',
		'admin',
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead'
	],
	'live.call': ['coordinator', 'admin'],
	// Under 18s (README). Guardian details and who is under 18: coordinators and admins only,
	// never volunteers, the worship team, editors or church staff.
	/** See who is under 18, their guardian contact, consent and the supervision prompts. */
	'minors.read': ['coordinator', 'admin'],
	/** Mark someone under 18 and record the guardian, consent and who is in a picture. */
	'minors.manage': ['coordinator', 'admin'],
	// Rota tools (README "Swaps", "Availability", "Draft rota helper").
	/** Offer one of your own jobs for a swap, and answer a swap asked of you (/my/swap). */
	'swaps.use': ['volunteer', 'coordinator', 'admin'],
	/** Approve or turn down an agreed swap: approving writes the Sheet. */
	'swaps.approve': ['coordinator', 'admin'],
	/** The draft rota helper's suggestions on /admin/draft (each acceptance is a rota.edit write). */
	'rota.draft': ['coordinator', 'admin'],
	// Practice drills, thanks and the Sunday recap (README). Never the worship-only roles.
	/** Play the practice drills and keep your own results (/my/learn/practice). */
	'practice.play': ['volunteer', 'coordinator', 'admin'],
	/** See the thanks sent to yourself. */
	'thanks.receive': ['volunteer', 'coordinator', 'admin'],
	/** Send, see and archive thanks (/admin/thanks). Coordinators only: no peer thanks. */
	'thanks.give': ['coordinator', 'admin'],
	/** Your own part of a Sunday's recap (/my/recap/<date>). */
	'recap.own': ['volunteer', 'coordinator', 'admin'],
	/** Make, edit and publish the Sunday recap (/admin/recap). */
	'recap.manage': ['coordinator', 'admin'],
	// Tours and tips (README "Tours and tips").
	/** Be shown tours and tips, and have what you did with them remembered. */
	'tours.use': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship',
		'worship:member',
		'worshipLead',
		'worship:lead',
		'creativeLead',
		'creative:member',
		'creative:lead',
		'youthCreator',
		'youth:member',
		'youthApprover',
		'youth:lead'
	],
	/** How many people finished or skipped each tour (counts only, never who). */
	'tours.counts': ['coordinator', 'admin'],
	'roles.manage': ['admin'],
	/**
	 * A team lead adds and removes MEMBERS of their own team (/admin/people/team; docs/TEAMS-PLAN.md
	 * answer 2). Which team, and never a lead, is re-checked on the server with
	 * `mayManageTeamMember` in every action: this row only opens the page. No AV lead exists:
	 * coordinators lead AV, whose members come from the Sheet. Each old lead grant sits beside its team role, one for one, until step 6.
	 */
	'teams.lead': [
		'creativeLead',
		'creative:lead',
		'youthApprover',
		'youth:lead',
		'worshipLead',
		'worship:lead',
		'admin'
	]
} as const satisfies Record<string, readonly AnyRole[]>;

export type Capability = keyof typeof CAPABILITIES;
export const CAPABILITY_NAMES = Object.keys(CAPABILITIES) as Capability[];

/** The base role plus granted roles, without repeats. No base role (not signed in) = none. */
export function rolesOf(
	base: Role | null | undefined,
	grants: readonly GrantRole[] = [],
	teamRoles: readonly TeamRole[] = []
): AnyRole[] {
	if (!base) return [];
	return [
		...new Set<AnyRole>([base, ...grants.filter(isGrantRole), ...teamRoles.filter(isTeamRole)])
	];
}

export function can(
	roles: readonly AnyRole[] | AnyRole | null | undefined,
	capability: Capability
): boolean {
	if (!roles) return false;
	const list: readonly AnyRole[] = typeof roles === 'string' ? [roles] : roles;
	const allowed: readonly AnyRole[] = CAPABILITIES[capability];
	return list.some((r) => allowed.includes(r));
}

/** The words shown beside someone's name for their roles. */
export function roleLabel(roles: readonly AnyRole[]): string {
	if (roles.includes('admin')) return 'Admin';
	if (roles.includes('coordinator')) return 'Coordinator';
	if (roles.includes('editor')) return 'Editor';
	if (roles.includes('viewer')) return 'Church staff';
	if (roles.includes('worshipLead')) return 'Worship leader';
	if (roles.includes('worship')) return 'Worship team';
	if (roles.includes('creativeLead')) return 'Creative lead';
	if (roles.includes('youthApprover')) return 'Youth approver';
	if (roles.includes('youthCreator')) return 'Youth creator';
	const team = roles.find((r): r is TeamRole => isTeamRole(r) && r !== 'av:member');
	if (team) return teamRoleLabel(team);
	return 'Media Team';
}
