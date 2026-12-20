// Who may do what: the one capability map. Shared by server guards (#lib/server/guards.ts)
// and components (navigation, edit buttons), so a button never shows for a 403.

import {
	isBuiltInTeam,
	isTeamRole,
	isYouthTeamRole,
	teamRoleLabel,
	teamRoleOf,
	type TeamRole
} from '#lib/teams.js';
import { onTeamNames, teamNameIn } from '#lib/team-names.js';
import { featureAllows, leadsSeats } from '#lib/team-features.js';

/** Base roles: from the Roster (volunteer), Setup C10 (coordinator), ADMIN_EMAILS (admin).
 *  guest = signed in only because of a grant (church staff or an editor off the rota): no
 *  Sundays, no team area; every capability comes from the grant. */
export type Role = 'guest' | 'volunteer' | 'coordinator' | 'admin';

// The base role (volunteer, coordinator, admin) comes from the Sheet and ADMIN_EMAILS as
// before. Admins may grant two more in D1 (role_grants, src/lib/server/role-grants.ts):
// editor (writes and publishes content, no rota) and viewer (church staff: reads the report
// and the guides). Grants only ever add; they never take away what the Sheet gives.
// pastor (2026-12-10, docs/REFERENCE.md "Accounts"): reads every team's pages, leader pages
// included (`mayView`), and writes nothing but chat, their own settings and the preacher's OK on a
// sermon clip. It is otherwise only ever in READ rows (pastor.spec.ts checks), and the hook refuses every other write from someone whose
// only role it is (`isPastorOnly`, `pastorMayWrite`).

// Teams (docs/TEAMS-PLAN.md, src/lib/teams.ts): seven team roles of the form team:level ride beside
// the base and grant roles, and CAPABILITIES names only them (worship:member and :lead for the band
// and the worship leader, creative:lead for the person who posts to Instagram and Facebook,
// youth:member and youth:lead for the youth account, which exists only while the hub setting
// "Youth account" is on). The five old grant strings (worship, worshipLead, creativeLead,
// youthCreator, youthApprover) are no longer in any row: they stay valid GrantRole values only so
// that old role_grants rows still read, and accessFor translates them to team roles (GRANT_TEAM_ROLE)
// for one release as a fallback. Both go once scripts/teams-migrate.mjs has moved and archived the
// rows. New people are given these roles through Teams, never as grants.

export type GrantRole =
	| 'editor'
	| 'viewer'
	| 'pastor'
	| 'worship'
	| 'worshipLead'
	| 'creativeLead'
	| 'youthCreator'
	| 'youthApprover';
/**
 * A marker, never a role anyone holds: a guardian looking at a linked child's hub carries it in
 * `locals.roles` beside the child's own roles (docs/GUARDIANS-PLAN.md). While it is there,
 * `can` answers yes only for the capabilities in ACTING_ALLOWED, so one check trims every guard
 * and every button at once.
 */
export const ACTING_ROLE = 'acting' as const;

// Per-team leaders (docs/CREATIVE-SPLIT-PLAN.md "The leader model"). Each team with a Leaders desk
// has a lead role `<team>:lead`: `creative:lead` is set on Roles (a team role), `av:lead` is never
// stored: Setup C10 (the base role `coordinator`) makes it, while the Sheet is the AV master.
// Admins lead every team. A future team is one more entry in LEADER_TEAMS, nothing else.
export const LEADER_TEAMS = ['av', 'creative'] as const;
export type LeaderTeam = (typeof LEADER_TEAMS)[number];
export const isLeaderTeam = (v: unknown): v is LeaderTeam => LEADER_TEAMS.includes(v as LeaderTeam);
/** The words for each Leaders desk ("Leaders, AV"). */
export const LEADER_TEAM_LABELS: Record<LeaderTeam, string> = { av: 'AV', creative: 'Creative' };
const DEFAULT_LEADER_TEAM_LABELS = { ...LEADER_TEAM_LABELS };
// From the `teams` table (team-names.ts); the object above is the code default.
onTeamNames((rows) => {
	for (const t of LEADER_TEAMS)
		LEADER_TEAM_LABELS[t] = teamNameIn(rows, t) ?? DEFAULT_LEADER_TEAM_LABELS[t];
});
/**
 * The worship band's team. Its lead is the stored team role `worship:lead` (like `creative:lead`)
 * plus admins, but it is NOT in LEADER_TEAMS: that list means "has a Leaders desk", and every
 * `leader` token, desk switcher, leaders chat room and enquiry split reads it that way. The band
 * desk lives under /worship-team, so `mayLead(roles, 'worship')` is the one question asked about it.
 */
export const WORSHIP_TEAM = 'worship' as const;
/** The derived AV lead role: from Setup C10, never stored in team_members. */
export const AV_LEAD = 'av:lead' as const;
export type LeadRole = `${LeaderTeam}:lead`;
export const leadRoleOf = (team: LeaderTeam): LeadRole => `${team}:lead`;

/**
 * Two words a CAPABILITIES row may hold instead of a role:
 * - `lead`: a lead of the team the page or action names (`can(roles, cap, team)`). With no team
 *   named, the AV team: every leader page built before per-team leaders is an AV page, and a page
 *   moves to its own team when it passes one (step 2 of the plan).
 * - `leader`: a lead of any team (the hub-wide pages every team lead keeps, answer 15).
 */
export type LeadToken = 'lead' | 'leader';
export type AnyRole =
	| Role
	| GrantRole
	| TeamRole
	| typeof AV_LEAD
	| typeof ACTING_ROLE
	/** A role in a team made in the hub (slice 4); only ever read through its features. */
	| `${string}:member`
	| `${string}:lead`;
export const GRANT_ROLES: readonly GrantRole[] = [
	'editor',
	'viewer',
	'pastor',
	'worship',
	'worshipLead',
	'creativeLead',
	'youthCreator',
	'youthApprover'
];

/** The only grants an admin can still give on the Roles screen; the rest are given through Teams. */
export const GIVABLE_GRANT_ROLES: readonly GrantRole[] = ['editor', 'viewer', 'pastor'];
export const isGivableGrant = (v: unknown): v is GrantRole =>
	GIVABLE_GRANT_ROLES.includes(v as GrantRole);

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
	/**
	 * The service page (/my/schedule/<date>, docs/REFERENCE.md "Service page"): who is on, the order,
	 * the times, for every team. No other capability fits: team.enter leaves out guests, live.follow
	 * leaves out Creative, band.read leaves out AV. It opens the page; each part asks its own question.
	 */
	'service.read': [
		'volunteer',
		'coordinator',
		'admin',
		'av:member',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Enter the coordinator area at all (its frame and sub-navigation). */
	'admin.enter': [
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:lead',
		'creative:lead',
		'youth:lead',
		'pastor'
	],
	/** The Worship workspace (/worship-team): the worship team, plus coordinators and admins. */
	'worship.enter': ['worship:member', 'worship:lead', 'coordinator', 'admin', 'pastor'],
	/**
	 * The Academy for people off the rota (the team layout's allow list): the worship team and the
	 * Creative team. The youth roles are not here: a teen's Academy opens through social.youth.make
	 * and only while the youth switch is on, and only the youth social courses (courseVisibleTo).
	 */
	'academy.guest': ['worship:member', 'worship:lead', 'creative:member', 'creative:lead'],
	/** The Creative team's courses (photo, video, social) for someone off the rota. Not youth social. */
	'courses.creative': ['creative:member', 'creative:lead'],
	/** Rota pages: overview, schedule, roster, training, Sheet checklists, setup, draft, logs, emails. */
	'rota.read': ['lead', 'admin', 'pastor'],
	/** See whose email address is not reaching them (a bounce or spam complaint) and mark it fixed. */
	'mail.problems': ['lead', 'admin'],
	/** Anything written to the Sheet. */
	'rota.edit': ['lead', 'admin'],
	/** Add people to the Roster and change their status, last date, email, services and monthly limit (contract 1.8). Never phones. */
	'roster.edit': ['lead', 'admin'],
	/** Change the services' times and the swap date (contract 1.8). Never the coordinators. */
	'setup.edit': ['coordinator', 'admin'],
	/** Open Rota setup for the parts every team shares (services and places), read only. */
	'services.read': ['leader', 'worship:lead', 'admin', 'pastor'],
	/**
	 * The shared service details (docs/FLEXIBLE-SERVICES-PLAN.md decision 3): the places, each
	 * service's name, usual place and livestream, and adding a special service. Every team's
	 * leaders. Times and the swap date stay setup.edit.
	 */
	'services.edit': ['leader', 'worship:lead', 'admin'],
	/**
	 * Change a team's job list (Rota setup > Jobs; the Worship team's are the band's seats): that
	 * team's leaders and admins. Always asked with the team the job list is about, never bare.
	 */
	'jobs.manage': ['lead', 'admin'],
	/** The "Try a Sunday" enquiries (real contact details). */
	'enquiries.read': ['lead', 'admin', 'pastor'],
	'report.read': ['coordinator', 'admin', 'viewer', 'pastor'],
	/** Rota health (/admin/health): each person's load, the goal and decisions. Not church staff. */
	'health.read': ['lead', 'admin', 'pastor'],
	/** How the livestream did, as counts (/admin/stream, the recap's stream line). Leaders only. */
	'stream.read': ['coordinator', 'admin', 'pastor'],
	/** Type or correct a service's stream numbers. */
	'stream.edit': ['coordinator', 'admin'],
	/** The church-staff overview (/admin/staff): this Sunday, gaps, training, counts. Read only. */
	'staff.overview': ['coordinator', 'admin', 'viewer', 'pastor'],
	'guides.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	'guides.edit': ['leader', 'admin', 'editor'],
	'guides.publish': ['leader', 'admin', 'editor'],
	'checklists.edit': ['coordinator', 'admin', 'editor'],
	/**
	 * Tick your own Sunday checklists (/my/checklist). AV only: the lists are Sound, ProPresenter,
	 * Stream and Camera (docs/TEAM-AUDIENCES-PLAN.md slice 5). `av:member` is anyone On rota in the
	 * Roster's AV column, Trained in an AV job, or on an AV job lately (teamsFor).
	 */
	'checklists.use': ['av:member', 'coordinator', 'admin'],
	'settings.edit': ['coordinator', 'admin', 'editor'],
	// The Youth account and Team focus switches on Hub settings: leaders and admins only.
	'settings.safeguarding': ['coordinator', 'admin'],
	/** The usual order of service (kind order, /admin/content/order): coordinators, editors and the worship leader. */
	'order.edit': ['coordinator', 'admin', 'editor', 'worship:lead'],
	'pages.edit': ['leader', 'admin', 'editor'],
	/** The All content list (/admin/content): each row shows only what the reader may edit. */
	'content.list': ['coordinator', 'admin', 'editor', 'worship:lead', 'creative:lead'],
	'pages.publish': ['leader', 'admin', 'editor'],
	/** Publish the home page (the front door): admins only. */
	'pages.publish.home': ['admin'],
	/** Publish or take down the privacy page (/privacy): admins only, once the church has said yes. */
	'privacy.publish': ['admin'],
	'media.upload': ['leader', 'admin', 'editor'],
	/** Write and publish the learning paths (one per job). Signing off a Sunday step is rota.edit. */
	'training.edit': ['lead', 'admin', 'editor'],
	/** Give a course, guide, job path or link to people (Assigned learning). Leaders only. */
	'learning.assign': ['lead', 'admin'],
	/** Write the glossary: the words with a dotted underline and their short meanings. */
	'glossary.edit': ['leader', 'admin', 'editor'],
	/** Choose the daily verses beside the greeting on My Sundays. */
	'verses.edit': ['leader', 'admin', 'editor'],
	/** The Church staff list (name, job title, work email) shown only in the team directory. */
	'staff.edit': ['coordinator', 'admin'],
	/**
	 * Check course questions and their answers (/admin/courses/review). Worship leaders may do it
	 * for worship-team courses only; every load and action also checks the course itself.
	 */
	'courses.review': ['coordinator', 'admin', 'editor', 'worship:lead'],
	/** This week's worship documents (orders of worship, blocking chart): the team and church staff. */
	'worship.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead',
		'pastor'
	],
	/**
	 * Switch the AI reader for worship orders on or off (/admin/worship; server/worship-ai.ts).
	 * Its own switch: nothing to do with the search AI features (search.ai).
	 */
	/**
	 * Find the worship documents page among the leader pages (the page itself reads with
	 * worship.read, which every volunteer holds, so the menu and search need a row of their own).
	 */
	'worship.desk': ['coordinator', 'admin', 'worship:lead', 'viewer', 'pastor'],
	'worship.ai': ['admin'],
	/**
	 * Switch reading Planning Center Services plans on or off and pick which service type is
	 * which service (/admin/worship; server/planning-center.ts). The token itself is a Worker secret.
	 */
	'worship.planning': ['admin'],
	/**
	 * Post, edit and archive news for one team's audience only (asked with that team). The wider
	 * news.edit holders (editors too) pass the route check as well. Every action also checks the
	 * item itself.
	 */
	'team.news': ['lead', 'coordinator', 'admin', 'editor'],
	/**
	 * The charts, lyrics and recordings on a service (server/music-store.ts): the worship team, its
	 * leaders and the pastors. Someone else who sings or plays that day opens that day's by serving.
	 */
	'music.read': ['worship:member', 'worship:lead', 'coordinator', 'admin', 'pastor'],
	/** The worship band rota (server/band-rota.ts): read the band, its Sundays and setlists. */
	'band.read': [
		'worship:member',
		'worship:lead',
		'coordinator',
		'admin',
		'creative:lead',
		'pastor'
	],
	/** Run the band rota: positions, templates, Sundays, seats, setlists. */
	'band.manage': ['worship:lead', 'admin'],
	/** Add, edit and take off band people, and read their details. Private. */
	'band.people': ['worship:lead', 'admin'],
	/** Keep the choir list: add and take off choir members (they have no rota). */
	'choir.manage': ['worship:lead', 'admin'],
	/** Read and move the band sign-up enquiries. */
	'band.enquiries': ['worship:lead', 'admin'],
	/**
	 * Create, edit, publish, move and archive guides in the `worship` area only. The wider
	 * guides.edit holders pass the route check too. Every action also checks the guide itself.
	 */
	'worship.guides': ['worship:lead', 'coordinator', 'admin', 'editor'],
	/** Archive, move or read again a worship document that came in wrong. */
	// The worship leader since 2026-12-12 (flow audit, Worship 7): the planner emails them, so they
	// add the week's file and fix a wrong one.
	'worship.manage': ['coordinator', 'admin', 'worship:lead'],
	/**
	 * Open the Team news editor (/admin/news) at all: anyone who may write some news. What they may
	 * write is news.edit (anything) or their team's audience only (worship.news, creative.news).
	 */
	'news.write': ['worship:lead', 'creative:lead', 'coordinator', 'admin', 'editor'],
	/** Post, change and archive Team news for any audience (/admin/news). */
	'news.edit': ['coordinator', 'admin', 'editor'],
	/** Change the words of the short emails and see their send history (/admin/emails). */
	'emails.edit': ['coordinator', 'admin'],
	/** The leaders' email controls: words, picture, on/off, day and time, test and Send now. */
	'emails.manage': ['coordinator', 'admin'],
	/** The Creative team's shoot board (/my/shoots): see shoots, claim a spot, say you uploaded. */
	'shoots.read': ['creative:member', 'creative:lead', 'coordinator', 'admin', 'pastor'],
	/** Post, edit and archive shoots (/admin/shoots). */
	'shoots.manage': ['coordinator', 'admin', 'creative:lead'],
	/** Take, give back, tick and mark uploaded a spot on a shoot (with shoots.read). The Creative team
	 *  on or off the rota (flow audit 2026-12-11): an off-rota claim is keyed `guest:<sign-in id>`. */
	'shoots.claim': ['creative:member', 'creative:lead', 'coordinator', 'admin'],
	/** Sunday prep (docs/REFERENCE.md "Sunday prep"): read the sermon series calendar (/my/series). */
	'prep.read': ['volunteer', 'coordinator', 'admin', 'creative:member', 'creative:lead', 'pastor'],
	/** Edit series, tick off what we need for a Sunday (/admin/prep). */
	'prep.manage': ['coordinator', 'admin', 'creative:lead'],
	/** Open the announcement loop on the projector machine (/loop). The Creative team makes the
	 *  slides, so its members and leads see them too (flow audit package 7, 2026-12-11). */
	'loop.view': ['volunteer', 'coordinator', 'admin', 'pastor', 'creative:member', 'creative:lead'],
	/** Add, order and end announcement slides; download the ZIP (/admin/prep/loop). */
	'loop.manage': ['coordinator', 'admin', 'creative:lead'],
	/** The brand kit (/my/brand): logos, colours, fonts, templates, do and don't, voice. */
	'brand.read': [
		'creative:member',
		'creative:lead',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'pastor'
	],
	/** Edit the brand kit lists and upload its files (/admin/content/brand). */
	'brand.edit': ['coordinator', 'admin', 'creative:lead'],
	/** Open the galleries shared with you (/my/galleries); mayViewGallery picks which ones. */
	'galleries.read': [
		'av:member',
		'creative:member',
		'creative:lead',
		'worship:member',
		'worship:lead',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'pastor'
	],
	/** Make galleries, pick their pictures, choose who sees them and make or turn off links. */
	'galleries.manage': ['coordinator', 'admin', 'creative:lead'],
	/** Ask the Media Team for work (media requests) and follow your own requests. */
	/** Run the media requests board (/admin/requests): accept, assign, deliver, decline. */
	// The Creative and Worship teams off the Roster too (flow audit 2026-12-11, package 1): the
	// requester is always personKey, so a guest never borrows a Roster name.
	'requests.send': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'creative:member',
		'creative:lead',
		'worship:member',
		'worship:lead'
	],
	'requests.manage': ['coordinator', 'admin', 'creative:lead'],
	/** Edit the Photo and Video field cards (/admin/content/field-cards; read with shoots.read). */
	'fieldcards.edit': ['coordinator', 'admin', 'creative:lead'],
	// Team chat (docs/REFERENCE.md "Team chat", docs/CHAT-PLAN.md): read and write in the rooms and threads a
	// person may be in. Which room is the room's own check (the thing a thread is about); these only
	// say who may use chat at all. Behind the hub setting teamChat (off: 404). Every team's leader is a chat leader like a coordinator (Worship 2026-12-05, Creative 2026-12-12); the worship team (on the Roster or off it) has chat since 2026-12-09, in its own team room.
	// The Creative team (on the rota or off it) has chat since 2026-12-11 (flow audit, package 1), in
	// its own team room, like the worship team; direct messages stay Roster adults only.
	/** Chat: read. */
	'chat.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Chat: post. */
	'chat.post': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Chat: react. */
	'chat.react': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Chat: rooms.manage. */
	'chat.rooms.manage': ['coordinator', 'admin', 'creative:lead', 'worship:lead'],
	/** Chat: moderate. */
	'chat.moderate': ['coordinator', 'admin', 'worship:lead', 'creative:lead'],
	/** Chat: oversee. */
	'chat.oversee': ['coordinator', 'admin', 'worship:lead', 'creative:lead'],
	/** Chat: join a room's voice call (team rooms, Leaders, Sunday crew; behind chatVoice). */
	'chat.voice': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Chat AI (server/chat-ai.ts, behind chatAi): ask @Hub, Catch me up, find a panic card. Runs only when the person asks. */
	'chat.ai': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead'
	],
	/** Chat AI for leaders: turn a thread into a draft guide (never published by AI) and draft a brief for an event or shoot. */
	'chat.ai.draft': ['coordinator', 'admin'],
	// The events rota (docs/REFERENCE.md "Events rota", src/lib/events.ts). A reader sees only the events of
	// teams they are on (`readableTeams`, from their team roles, which pick the teams and open
	// nothing); a lead manages only their own team's (`mayManageEvent`).
	// The youth roles stay out (their fence is the test in roles.spec.ts): Youth social events are
	// the coordinators' while the Youth account setting is on.
	/** See your teams' events (/my/events) and take an open place (taking also needs team.enter). */
	'events.read': ['volunteer', 'coordinator', 'admin', 'pastor'],
	/** Add, edit, archive and staff events (/admin/events): own team only, unless events.all. */
	'events.manage': ['coordinator', 'admin', 'creative:lead', 'worship:lead'],
	/** Every team's events, AV's included (AV has no lead). */
	'events.all': ['coordinator', 'admin'],
	/** Read every team's events without managing any (readableTeams): the pastors. */
	'events.view.all': ['coordinator', 'admin', 'pastor'],
	// The social desk (docs/REFERENCE.md "Social desk"). Never the worship-only roles; church staff only
	// for the preacher's OK on a sermon clip (a later piece of docs/SOCIAL-PLAN.md).
	/** The week planner (/my/social): see the board, add ideas, make posts, tick checklists. */
	'social.read': ['creative:member', 'creative:lead', 'coordinator', 'admin', 'pastor'],
	/** Mark Posted, move a post to next week, archive one, edit the social lists. */
	'social.manage': ['coordinator', 'admin', 'creative:lead'],
	// Video review (docs/REFERENCE.md "Video review"): watch a video before it is posted, comment on a moment.
	/** Open the reviews (/my/social/reviews), upload a video, comment, reply and resolve. */
	'reviews.read': ['creative:member', 'creative:lead', 'coordinator', 'admin', 'pastor'],
	/** Mark the newest version Approved or Needs changes, and put a review away. */
	'reviews.approve': ['coordinator', 'admin', 'creative:lead'],
	// The youth account (docs/REFERENCE.md "Social desk"): only while the hub setting is on, and never
	// the worship-only roles or church staff. The youth grants open nothing else.
	/** The Youth board: add ideas, "I'll make it", captions, checklists, "Ask for a check". */
	'social.youth.make': ['youth:member', 'youth:lead', 'coordinator', 'admin'],
	/** Approve (Ready to post), "Needs a change", Posted, Taken down, carry, archive, edit the youth lists. */
	'social.youth.approve': ['youth:lead', 'admin'],
	/**
	 * See the youth OK-to-post list and write the end-of-term review (/my/social/ok-list,
	 * /my/social/term). Changing the list is social.youth.approve. Never a youth creator.
	 */
	'social.youth.oversee': ['youth:lead', 'coordinator', 'admin'],
	/**
	 * Give or take back the preacher's OK on a sermon clip (/admin/clips). The pastor is the
	 * preacher, so this is the one write on the pastor's row (flow audit round 2, finding 1).
	 */
	'clips.approve': ['coordinator', 'admin', 'creative:lead', 'viewer', 'pastor'],
	/** The team directory (/my/team), member profiles and their pictures: the team only. The
	 *  Creative team off the rota since 2026-12-11 (flow audit, package 1). */
	'team.directory': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Team news (/my/news): everyone on a team, on the rota or off it (flow audit 2026-12-11). What
	 *  each person sees is still `readerFor`; a guest's jobs are never looked up. */
	'news.read': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'pastor'
	],
	/** Your own numbers (/my/insights): a guest sees the team's counts and their own Academy numbers,
	 *  never a rota row (they have none). Flow audit 2026-12-11. */
	'insights.read': [
		'volunteer',
		'coordinator',
		'admin',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead'
	],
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
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'youth:member',
		'youth:lead',
		'pastor'
	],
	/** Turn notifications to phones off, to a test phone or on, and send a test (/admin/switches). */
	'push.manage': ['admin'],
	/** Post, change and archive team meetings and rehearsals (/admin/meetings). */
	'meetings.edit': ['coordinator', 'admin'],
	/** Write and publish the First Sunday pack (/admin/first-sunday). */
	'firstSunday.edit': ['coordinator', 'admin', 'editor'],
	/** Plan someone's first Sunday and buddy, see New people and their "How was it?". */
	'newcomers.manage': ['lead', 'admin'],
	/** Send feedback about the hub (the worship team too, since 2026-12-09). */
	'feedback.send': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead'
	],
	/** Read and sort feedback (/admin/feedback). */
	'feedback.triage': ['leader', 'admin'],
	// Gear, faults and panic cards (docs/REFERENCE.md). Never the worship-only roles. AV only (slice 5 of
	// docs/TEAM-AUDIENCES-PLAN.md): the AV team, not the base volunteer, so a Creative-only person
	// does not get the booth's kit.
	/** The equipment list and the "Something's wrong" cards (/my/gear, /my/help, /g/<id>). */
	'gear.read': ['av:member', 'coordinator', 'admin', 'pastor'],
	/** Report a fault on an item or from a help card. */
	'faults.report': ['av:member', 'coordinator', 'admin'],
	/** Add, change and archive gear, its private notes and stickers (/admin/gear). */
	'gear.manage': ['coordinator', 'admin'],
	/** The fault list: who reported what, states and archive (/admin/faults). */
	'faults.manage': ['coordinator', 'admin'],
	/** The team's to-dos (/my/todos): add one, take an open one, tick your own, give one back.
	 *  The Creative and Worship teams off the Roster too: a to-do is keyed by personKey. */
	'todos.read': [
		'volunteer',
		'coordinator',
		'admin',
		'creative:member',
		'creative:lead',
		'worship:member',
		'worship:lead'
	],
	/** Hand a to-do to a person, edit or archive any, and run routines (the Routines tab). */
	'todos.manage': ['coordinator', 'admin'],
	/** Write the "Something's wrong" cards (/admin/panic). */
	'panic.edit': ['coordinator', 'admin'],
	// Licensing (docs/REFERENCE.md "Licensing"). Leaders only: the song log and the licence list.
	/** The song use log, its report and the CCLI file (/admin/songs). */
	'songs.manage': ['coordinator', 'admin'],
	/** The list of the team's licences and when they renew (/admin/licences). */
	'licences.manage': ['coordinator', 'admin'],
	// The document library (docs/REFERENCE.md "Document library"). The worship team reads it too (2026-12-09).
	/** Browse, open and search the team's documents and manuals (/wiki/library). */
	'library.read': ['volunteer', 'coordinator', 'admin', 'worship:member', 'worship:lead', 'pastor'],
	/** Add, change and archive documents, and see the coordinator-only ones. */
	'library.manage': ['coordinator', 'admin'],
	/** Search words, searches that found nothing, "reindex everything" (docs/SEARCH.md). */
	'search.manage': ['coordinator', 'admin'],
	/** Turn the search's AI features on or off (they can cost money). */
	'search.ai': ['admin'],
	// Live Sunday mode (docs/REFERENCE.md). Following is the AV team and the worship team (This Sunday's
	// boards and the run are the booth's); only coordinators and admins call: start, standby, go,
	// back, jump, take over, end, and the show report.
	'live.follow': ['av:member', 'coordinator', 'admin', 'worship:member', 'worship:lead', 'pastor'],
	'live.call': ['coordinator', 'admin'],
	// Stage message (docs/CHAT-NEXT-PLAN.md section 7): the booth bridge's one write, a short line on ProPresenter's stage display. The live run's callers.
	'stage.send': ['coordinator', 'admin'],
	// Booth links (docs/REFERENCE.md "Booth bridge"): read-only lamps from OBS, ProPresenter and the desk.
	/** See "Is the booth ready?" lamps on This Sunday and the order page. */
	'booth.status': ['av:member', 'coordinator', 'admin', 'pastor'],
	/** Switch each booth link on or off and see when the bridge was last heard from. */
	'integrations.manage': ['admin'],
	// Live captions (docs/REFERENCE.md "Live captions", docs/CAPTIONS-PLAN.md). Watching uses live.follow.
	/** Start and stop captions from the booth, keep a transcript, make the watch and OBS links. */
	'captions.run': ['coordinator', 'admin'],
	/** Switch live captions on or off (they use the Workers AI allowance). */
	'captions.switch': ['admin'],
	/** Read the transcripts a leader chose to keep: prayers and children's names may be in them. */
	'captions.transcripts': ['coordinator', 'admin'],
	// Under 18s (docs/REFERENCE.md). Guardian details and who is under 18: coordinators and admins only,
	// never volunteers, the worship team, editors or church staff.
	/** See who is under 18, their guardian contact, consent and the supervision prompts. */
	'minors.read': ['lead', 'admin', 'pastor'],
	/** Mark someone under 18 and record the guardian, consent and who is in a picture. */
	'minors.manage': ['coordinator', 'admin'],
	/**
	 * Linked children and their guardians (docs/GUARDIANS-PLAN.md): OK or decline an ask from the
	 * "Needs you" row, pick the child's Roster row, end a link. Leaders only; a guardian's own
	 * "Add my child" needs only `team.enter`.
	 */
	'guardians.manage': ['coordinator', 'admin'],
	/**
	 * Safeguarding training dates (docs/REFERENCE.md "Safeguarding training dates"): per person only a
	 * training name, the date done and the date it runs out. Read and written only with this;
	 * never search, notices, exports, the directory or a volunteer page.
	 */
	'safeguarding.manage': ['coordinator', 'admin'],
	// Rota tools (docs/REFERENCE.md "Swaps", "Availability", "Draft rota helper").
	/**
	 * Offer one of your own jobs for a swap, and answer a swap asked of you (/my/swap). AV jobs swap
	 * between people On rota, Photo and Video between people on the Creative rota (swaps.ts).
	 */
	'swaps.use': ['av:member', 'creative:member', 'creative:lead', 'coordinator', 'admin'],
	/** Approve or turn down an agreed swap: approving writes the Sheet. A lead of the swap's team. */
	'swaps.approve': ['lead', 'admin'],
	/** The draft rota helper's suggestions on /admin/draft (each acceptance is a rota.edit write). */
	'rota.draft': ['lead', 'admin'],
	// Practice drills, thanks and the Sunday recap (docs/REFERENCE.md). Never the worship-only roles.
	/** Play the practice drills and keep your own results (/my/learn/practice). */
	'practice.play': ['volunteer', 'coordinator', 'admin'],
	/** See the thanks sent to yourself. */
	'thanks.receive': ['volunteer', 'coordinator', 'admin'],
	/** Send, see and archive thanks (/admin/thanks). Coordinators only: no peer thanks. */
	'thanks.give': ['lead', 'admin'],
	/** Your own part of a Sunday's recap (/my/recap/<date>). */
	'recap.own': ['volunteer', 'coordinator', 'admin'],
	/** Make, edit and publish the Sunday recap (/admin/recap). */
	'recap.manage': ['coordinator', 'admin'],
	// Tours and tips (docs/REFERENCE.md "Tours and tips").
	/** Be shown tours and tips, and have what you did with them remembered. */
	'tours.use': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'worship:member',
		'worship:lead',
		'creative:member',
		'creative:lead',
		'youth:member',
		'youth:lead',
		'pastor'
	],
	/** How many people finished or skipped each tour (counts only, never who). */
	'tours.counts': ['leader', 'admin'],
	'roles.manage': ['admin'],
	/**
	 * A team lead adds and removes MEMBERS of their own team (/admin/people/team; docs/TEAMS-PLAN.md
	 * answer 2). Which team, and never a lead, is re-checked on the server with
	 * `mayManageTeamMember` in every action: this row only opens the page. No AV lead exists:
	 * coordinators lead AV, whose members come from the Sheet.
	 */
	'teams.lead': ['creative:lead', 'youth:lead', 'worship:lead', 'admin'],
	/**
	 * Add, rename, retire and bring back a team (slice 8, Hub settings). The hub's own leaders
	 * only: an admin or an AV leader. A team's own leader never gets it (audit question 1).
	 */
	'teams.manage': ['admin', 'coordinator']
} as const satisfies Record<string, readonly (AnyRole | LeadToken)[]>;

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

/**
 * The roles with the team role of any old grant string added (worship to worship:member and so
 * on). No CAPABILITIES row names the old strings any more, so `can` looks through this: a role
 * list that still carries one (an old session, a test) reaches exactly what its team role does.
 * Part of the one-release fallback with `accessFor`'s translation; both go together. Real role
 * lists from `accessFor` no longer carry the old strings (it hands out the team role, and drops
 * the youth ones while the Youth account setting is off).
 */
export function withTeamRoles(roles: readonly AnyRole[]): AnyRole[] {
	return [
		...new Set<AnyRole>([
			...roles,
			...roles.flatMap((r) => {
				const t = isGrantRole(r) ? teamRoleOf(r) : null;
				// Never youth:*: the Youth account setting drops those in accessFor, and a raw string must not bring them back.
				return t && !isYouthTeamRole(t) ? [t] : [];
			}),
			// Setup C10 (the base role `coordinator`) leads AV: the derived av:lead.
			...(roles.includes('coordinator') ? [AV_LEAD] : [])
		])
	];
}

/**
 * What a guardian may do while looking at a child's hub: rota things only. The Sundays and the
 * team's own pages, confirming, "I can't make it", swaps, away dates, cover answers, the Sunday
 * checklists, reading guides and lessons, and For you. Never chat, exams and lesson checks (those
 * are refused in their actions), practice scores, video review, social, shoot claims, the team
 * directory's editing, or any leader power. A new capability is off while acting until it is added
 * here with a reason.
 */
export const ACTING_ALLOWED: readonly string[] = [
	'team.enter',
	'checklists.use',
	'swaps.use',
	'guides.read',
	'notices.read',
	'events.read',
	'tours.use',
	'recap.own',
	'thanks.receive'
];

/**
 * Does this person hold the capability? `team` is the team a page or action is about (the
 * Leaders desk it sits in, the slot's team, the person's team): it decides what a `lead` row
 * means. Left out, `lead` means a lead of AV (see LeadToken).
 */
export function can(
	roles: readonly AnyRole[] | AnyRole | null | undefined,
	capability: Capability,
	team?: string
): boolean {
	if (!roles) return false;
	const list = withTeamRoles(typeof roles === 'string' ? [roles] : roles);
	if (list.includes(ACTING_ROLE) && !ACTING_ALLOWED.includes(capability)) return false;
	const allowed: readonly (AnyRole | LeadToken)[] = CAPABILITIES[capability];
	if (list.some((r) => allowed.includes(r))) return true;
	if (
		allowed.includes('lead') &&
		leadsSeats(team ?? 'av') &&
		list.includes(`${team ?? 'av'}:lead` as AnyRole)
	)
		return true;
	if (allowed.includes('leader') && LEADER_TEAMS.some((t) => list.includes(leadRoleOf(t))))
		return true;
	// A team's own features (slice 4): what a team added in the hub is decided by, and what the four
	// known teams' legacy rows above already say, proved equal in team-features.spec.ts.
	return featureAllows(list, capability);
}

/**
 * Leads this team: `<team>:lead` (AV's from Setup C10), or an admin, who leads every team. The
 * one check behind every team-scoped leader page; never a role-name compare in a page.
 */
export function mayLead(
	who: { roles: readonly AnyRole[] } | readonly AnyRole[] | null | undefined,
	team: string
): boolean {
	const roles = !who ? [] : Array.isArray(who) ? who : (who as { roles: readonly AnyRole[] }).roles;
	const list = withTeamRoles(roles);
	if (list.includes(ACTING_ROLE)) return false;
	return list.includes('admin') || list.includes(`${team}:lead`);
}

/**
 * May see this team's leader pages: a lead of it (`mayLead`) or a pastor, who reads every team.
 * Only for reading: every "may change" check stays `mayLead`, and the hook refuses a pastor's
 * writes (`pastorMayWrite`).
 */
export function mayView(
	who: { roles: readonly AnyRole[] } | readonly AnyRole[] | null | undefined,
	team: LeaderTeam | typeof WORSHIP_TEAM
): boolean {
	const roles = !who ? [] : Array.isArray(who) ? who : (who as { roles: readonly AnyRole[] }).roles;
	if (roles.includes(ACTING_ROLE)) return false;
	return mayLead(roles, team) || roles.includes('pastor');
}

/** The teams whose leader pages this person may see, in LEADER_TEAMS order. */
export function viewTeamsOf(roles: readonly AnyRole[] | null | undefined): LeaderTeam[] {
	return LEADER_TEAMS.filter((t) => mayView(roles ?? [], t));
}

/** Roles that may write something of their own beyond chat (a pastor holding one keeps it). */
const WRITING_ROLES: readonly AnyRole[] = ['volunteer', 'coordinator', 'admin', 'editor'];

/**
 * A pastor and nothing that writes: no Sundays, no grant or team role but `pastor` and `viewer`.
 * The hook refuses such a person's every write outside `pastorMayWrite`.
 */
export function isPastorOnly(roles: readonly AnyRole[] | null | undefined): boolean {
	if (!roles?.includes('pastor')) return false;
	// withTeamRoles turns an old grant string into its team role, so those count as writing too.
	return !withTeamRoles(roles).some((r) => WRITING_ROLES.includes(r) || isTeamRole(r));
}

/**
 * The writes a pastor-only person may make: their own chat, settings and marks, never a team's
 * data. Paths, matched whole or as a prefix with a slash; anything else is refused in the hook.
 */
export const PASTOR_WRITES: readonly string[] = [
	// The preacher's OK on a sermon clip (the page checks clips.approve itself).
	'/admin/clips',
	// The same OK on Church overview (step 11): its only actions are giveOk and takeBackOk, which
	// check clips.approve themselves. Never add another action to /admin/staff.
	'/admin/staff',
	'/my/chat',
	'/my/settings',
	'/my/nav',
	'/my/for-you',
	'/my/home/mark',
	'/tours/mark',
	'/push',
	'/theme',
	'/text',
	'/sign-out'
];

export function pastorMayWrite(path: string): boolean {
	return PASTOR_WRITES.some(
		(p) => path === p || path.startsWith(`${p}/`) || path.startsWith(`${p}?`)
	);
}

/** The teams this person leads, in LEADER_TEAMS order (an admin: all of them). */
export function leadTeamsOf(roles: readonly AnyRole[] | null | undefined): LeaderTeam[] {
	return LEADER_TEAMS.filter((t) => mayLead(roles ?? [], t));
}

/** Team roles in the order their words win in roleLabel (leads first, the worship team first). */
const LABEL_ORDER: readonly TeamRole[] = [
	'worship:lead',
	'worship:member',
	'creative:lead',
	'youth:lead',
	'youth:member',
	'creative:member'
];

/** The words shown beside someone's name for their roles (an old grant reads as its team role). */
export function roleLabel(roles: readonly AnyRole[]): string {
	if (roles.includes('admin')) return 'Admin';
	if (roles.includes('coordinator')) return 'AV leader';
	if (roles.includes('editor')) return 'Editor';
	if (roles.includes('pastor')) return 'Pastor';
	if (roles.includes('viewer')) return 'Church staff';
	const teams = new Set<TeamRole>();
	for (const r of roles) {
		const t = isTeamRole(r) ? r : isGrantRole(r) ? teamRoleOf(r) : null;
		if (t) teams.add(t);
	}
	// A team made later has no place in the built-in order: its role reads by its own name.
	const team =
		LABEL_ORDER.find((t) => teams.has(t)) ??
		[...teams].find((t) => !isBuiltInTeam(t.split(':')[0]));
	if (team) return teamRoleLabel(team);
	return 'Team member';
}
