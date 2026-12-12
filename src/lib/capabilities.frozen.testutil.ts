// The capability map as it stood just before docs/TEAMS-PLAN.md step 6 removed the old grant strings
// (worship, worshipLead, creativeLead, youthCreator, youthApprover) from every row. Frozen on
// purpose and never edited: teams.spec.ts compares what each old grant reaches (through its team
// role) with what it reached here. Test only; the live map is capabilities.ts.
export const FROZEN_CAPABILITIES: Record<string, readonly string[]> = {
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
	/** The Worship workspace (/worship-team): the worship team, plus coordinators and admins. */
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
	/** The "Try a Sunday" enquiries (real contact details). */
	'enquiries.read': ['coordinator', 'admin'],
	'report.read': ['coordinator', 'admin', 'viewer'],
	/** Rota health (/admin/health): each person's load, the goal and decisions. Not church staff. */
	'health.read': ['coordinator', 'admin'],
	'roster.edit': ['coordinator', 'admin'],
	'setup.edit': ['coordinator', 'admin'],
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
	/** Added 2026-12-03 (the privacy page): no old grant ever reached it. */
	'privacy.publish': ['admin'],
	'media.upload': ['coordinator', 'admin', 'editor'],
	/** Write and publish the learning paths (one per job). Signing off a Sunday step is rota.edit. */
	'training.edit': ['coordinator', 'admin', 'editor'],
	/** Write the glossary: the words with a dotted underline and their short meanings. */
	'glossary.edit': ['coordinator', 'admin', 'editor'],
	/** Added after the freeze (2026-12-03): no old grant ever reached it. */
	'verses.edit': ['coordinator', 'admin', 'editor'],
	/** Added after the freeze (2026-12-03): no old grant ever reached it. */
	'staff.edit': ['coordinator', 'admin'],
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
	// Added on purpose 2026-12-12 (flow audit, Worship 7): the leader page's place in menus.
	'worship.desk': ['coordinator', 'admin', 'worshipLead', 'worship:lead', 'viewer', 'pastor'],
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
	// worship:lead added on purpose 2026-12-12 (flow audit, Worship 7): their own week's files.
	'worship.manage': ['coordinator', 'admin', 'worshipLead', 'worship:lead'],
	/** Post, change and archive Team news (/admin/news). */
	'news.edit': ['coordinator', 'admin', 'editor'],
	/** Change the words of the short emails and see their send history (/admin/emails). */
	'emails.edit': ['coordinator', 'admin'],
	/** The Creative team's shoot board (/my/shoots): see shoots, claim a spot, say you uploaded. */
	'shoots.read': ['volunteer', 'coordinator', 'admin', 'creativeLead', 'creative:lead'],
	/** Post, edit and archive shoots (/admin/shoots). */
	'shoots.manage': ['coordinator', 'admin', 'creativeLead', 'creative:lead'],
	/** Ask the Media Team for work (media requests). */
	'requests.send': [
		'volunteer',
		'coordinator',
		'admin',
		'editor',
		'viewer',
		'creativeLead',
		'creative:lead'
	],
	/** Run the media requests board. */
	'requests.manage': ['coordinator', 'admin', 'creativeLead', 'creative:lead'],
	// The social desk (docs/REFERENCE.md "Social desk"). Never the worship-only roles; church staff only
	// for the preacher's OK on a sermon clip (a later piece of docs/SOCIAL-PLAN.md).
	/** The week planner (/my/social): see the board, add ideas, make posts, tick checklists. */
	'social.read': ['volunteer', 'coordinator', 'admin', 'creativeLead', 'creative:lead'],
	/** Mark Posted, move a post to next week, archive one, edit the social lists. */
	'social.manage': ['coordinator', 'admin', 'creativeLead', 'creative:lead'],
	// The youth account (docs/REFERENCE.md "Social desk"): only while the hub setting is on, and never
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
	/** Built alongside step 6 (youth follow-ups): the row it had on its branch before the merge. */
	'social.youth.oversee': ['youthApprover', 'youth:lead', 'coordinator', 'admin'],
	/** Built after step 6 (events rota, 2026-12-03): each row as it would have stood then. */
	'events.read': ['volunteer', 'coordinator', 'admin'],
	'events.manage': [
		'coordinator',
		'admin',
		'creativeLead',
		'creative:lead',
		'worshipLead',
		'worship:lead'
	],
	'events.all': ['coordinator', 'admin'],
	/** Give the preacher's OK on a sermon clip (not used yet: the clip picker comes later). */
	// pastor added on purpose 2026-12-12 (flow audit round 2, finding 1): the preacher gives the OK.
	'clips.approve': ['coordinator', 'admin', 'creativeLead', 'creative:lead', 'viewer', 'pastor'],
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
	// Gear, faults and panic cards (docs/REFERENCE.md). Never the worship-only roles.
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
	// The document library (docs/REFERENCE.md "Document library"). Never the worship-only roles.
	/** Browse, open and search the team's documents and manuals (/wiki/library). */
	'library.read': ['volunteer', 'coordinator', 'admin'],
	/** Add, change and archive documents, and see the coordinator-only ones. */
	'library.manage': ['coordinator', 'admin'],
	/** Search words, searches that found nothing, "reindex everything" (docs/SEARCH.md). */
	'search.manage': ['coordinator', 'admin'],
	/** Turn the search's AI features on or off (they can cost money). */
	'search.ai': ['admin'],
	// Live Sunday mode (docs/REFERENCE.md). Following is the team and the worship team; only coordinators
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
	// Under 18s (docs/REFERENCE.md). Guardian details and who is under 18: coordinators and admins only,
	// never volunteers, the worship team, editors or church staff.
	/** See who is under 18, their guardian contact, consent and the supervision prompts. */
	'minors.read': ['coordinator', 'admin'],
	/** Mark someone under 18 and record the guardian, consent and who is in a picture. */
	'minors.manage': ['coordinator', 'admin'],
	// Rota tools (docs/REFERENCE.md "Swaps", "Availability", "Draft rota helper").
	/** Offer one of your own jobs for a swap, and answer a swap asked of you (/my/swap). */
	'swaps.use': ['volunteer', 'coordinator', 'admin'],
	/** Approve or turn down an agreed swap: approving writes the Sheet. */
	'swaps.approve': ['coordinator', 'admin'],
	/** The draft rota helper's suggestions on /admin/draft (each acceptance is a rota.edit write). */
	'rota.draft': ['coordinator', 'admin'],
	// Practice drills, thanks and the Sunday recap (docs/REFERENCE.md). Never the worship-only roles.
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
	// Tours and tips (docs/REFERENCE.md "Tours and tips").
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
};
