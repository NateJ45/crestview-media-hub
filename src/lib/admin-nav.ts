// The coordinator area's pages, in sub-navigation order. `cap` decides who sees each one
// (the page's own load checks the same capability).
import { SHELVED_ADMIN } from '#lib/sunday-shelf.js';
import { byDesk } from '#lib/team-pick.js';
import { addedJobTeams, reachesAll, withoutAddedTeams } from '#lib/team-reach.js';
import {
	can,
	leadTeamsOf,
	viewTeamsOf,
	type Capability,
	type LeaderTeam
} from '#lib/capabilities.js';

export interface AdminPage {
	href: string;
	label: string;
	title: string;
	lede: string;
	/** The one sentence drawn under the title: something a person must know to use the page. */
	note?: string;
	/** Icon beside the label in the sub-navigation. */
	icon: AdminIcon;
	/** Who may open it (CAPABILITIES in #lib/capabilities.ts). */
	cap: Capability;
	/**
	 * The Leaders desks this page sits on (docs/CREATIVE-SPLIT-PLAN.md step 1). Its tab shows only on
	 * those desks, and `cap` is checked for the desk's team (`can(roles, cap, team)`). Left out: a
	 * hub-wide page (Content, Roles, Insights), on every desk, checked with no team.
	 */
	teams?: LeaderTeam[];
	/**
	 * The page holds only things every team shares (the services, the places). A leader whose capability
	 * comes from a team added in the hub has nothing of their own here, so it is not theirs to open
	 * (`teamReach`, team-reach.ts); the page's load says the same.
	 */
	shared?: true;
	/**
	 * The page holds only the things of teams added in the hub: open to whoever holds `cap` for one
	 * of them (its own leader, an admin), and to nobody while there is no such team.
	 */
	added?: true;
}

export type AdminIcon =
	'home' | 'calendar' | 'team' | 'route' | 'list' | 'clock' | 'slides' | 'mail' | 'book' | 'chart';

export const adminPages: AdminPage[] = [
	{
		href: '/admin',
		// Editors and church staff are sent on to their own page (+page.server.ts).
		cap: 'rota.read',
		teams: ['av'],
		icon: 'home',
		label: 'Overview',
		title: 'Needs you',
		lede: 'What is waiting on you, one row each, most urgent first.'
	},
	{
		// Today on the Creative desk: the Creative rows of Needs you (shoots, clips, requests,
		// enquiries that picked Photo or Video). No AV rota data is read for it.
		href: '/admin/creative',
		cap: 'rota.read',
		teams: ['creative'],
		icon: 'home',
		label: 'Overview',
		title: 'Needs you, Creative',
		lede: 'What needs you first on the Creative team.'
	},
	// The rest of the Creative desk (docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md
	// "Creative leaders' desk"). Each page checks `requireLead(..., 'creative', ...)` itself.
	{
		href: '/admin/creative/schedule',
		cap: 'rota.read',
		teams: ['creative'],
		icon: 'calendar',
		label: 'Schedule',
		title: 'Schedule',
		lede: 'Photo and Video each Sunday, then the shoots and Creative events coming up.'
	},
	{
		href: '/admin/creative/people',
		cap: 'rota.read',
		teams: ['creative'],
		icon: 'team',
		label: 'Creative rota',
		title: 'Creative rota',
		lede: 'Who is on the Creative rota, their Photo and Video marks and sign-offs.'
	},
	{
		href: '/admin/creative/health',
		cap: 'health.read',
		teams: ['creative'],
		icon: 'chart',
		label: 'Rota health',
		title: 'Creative rota health',
		lede: 'Photo and Video Sundays per person and the bench for each job.'
	},
	{
		href: '/admin/creative/emails',
		cap: 'shoots.manage',
		teams: ['creative'],
		icon: 'mail',
		label: 'Emails',
		title: 'Creative emails',
		lede: 'The shoot-week email and the leader alerts, as they would read. Nothing is sent from here.'
	},
	{
		// The browsable index of every leader page this person may open (docs/REFERENCE.md "Leaders' index").
		href: '/admin/all',
		cap: 'admin.enter',
		icon: 'list',
		label: 'All pages',
		title: 'All leader pages',
		lede: 'Every page you can open in the leaders area, by destination. Search by name or by what it does.'
	},
	{
		href: '/admin/staff',
		cap: 'staff.overview',
		icon: 'calendar',
		label: 'Church overview',
		title: 'Church overview',
		lede: 'This Sunday, the jobs still open and how the team is doing. Nothing here can be changed.',
		note: 'Nothing here can be changed.'
	},
	{
		href: '/admin/schedule',
		cap: 'rota.read',
		teams: ['av'],
		icon: 'calendar',
		label: 'Schedule',
		title: 'Schedule',
		lede: 'Pick a name for any job and press Save. It goes straight into the rota.',
		note: 'Save goes straight into the rota.'
	},
	{
		// One board for both desks (2026-12-11): the workspace picks whose cards it shows.
		href: '/admin/enquiries',
		cap: 'enquiries.read',
		teams: ['av', 'creative'],
		icon: 'mail',
		label: 'Enquiries',
		title: 'Enquiries',
		lede: 'People who asked to try a Sunday. Move a card as things go; nobody is emailed.',
		note: 'Moving a card emails nobody.'
	},
	{
		href: '/admin/training',
		cap: 'rota.read',
		teams: ['av'],
		icon: 'route',
		label: 'Training',
		title: 'Training',
		lede: 'Who can do each job. Changes go to the Training tab.'
	},
	{
		href: '/admin/training/assigned',
		cap: 'learning.assign',
		teams: ['av'],
		icon: 'route',
		label: 'Assigned learning',
		title: 'Assigned learning',
		lede: 'Give a course, guide, path or link to people. They see it in the Academy; nothing on the Training tab changes.'
	},
	{
		href: '/admin/people',
		cap: 'rota.read',
		teams: ['av'],
		icon: 'team',
		label: 'People',
		title: 'People',
		lede: 'Everyone on the Roster in one list: status, services and limits change on the row, one page each for jobs, learning and Sundays.'
	},
	{
		href: '/admin/new-people',
		cap: 'newcomers.manage',
		teams: ['av'],
		icon: 'team',
		label: 'New people',
		title: 'New people',
		lede: 'Everyone in their first eight weeks, and what would help each of them next.'
	},
	{
		href: '/admin/people/children',
		cap: 'guardians.manage',
		teams: ['av'],
		icon: 'team',
		label: 'Linked children',
		title: 'Linked children',
		lede: "A guardian asked for their child to be linked, so they get the child's emails and can look at their hub."
	},
	{
		href: '/admin/first-sunday',
		cap: 'firstSunday.edit',
		teams: ['av'],
		icon: 'book',
		label: 'First Sunday',
		title: 'First Sunday pack',
		lede: 'What a newcomer reads before they come: where to go, when, and what will happen.'
	},
	{
		// The page itself needs requests.send; the nav entry follows who has a leaders area at all.
		href: '/admin/requests',
		cap: 'staff.overview',
		icon: 'mail',
		label: 'Requests',
		title: 'Media requests',
		lede: 'Ask the Media Team for a graphic, a slide, a video, photos or AV. Leaders run the board.'
	},
	{
		href: '/admin/feedback',
		cap: 'feedback.triage',
		icon: 'mail',
		label: 'Feedback',
		title: 'Feedback',
		lede: 'What the team has said about the hub. Mark it noted or done, or archive it.'
	},
	{
		href: '/admin/paths',
		cap: 'training.edit',
		icon: 'route',
		label: 'Learning paths',
		title: 'Learning paths',
		lede: 'The steps someone takes to learn each job, from the first video to running it alone.'
	},
	{
		href: '/admin/courses',
		cap: 'training.edit',
		icon: 'book',
		label: 'Courses',
		title: 'Courses',
		lede: 'Lessons and a short final exam for each topic. Edit them here; volunteers see what you publish.'
	},
	{
		href: '/admin/courses/review',
		cap: 'courses.review',
		icon: 'list',
		label: 'Questions to check',
		title: 'Questions to check',
		lede: 'Course questions no person has checked yet. Read each one and its answer, then mark it checked.'
	},
	{
		href: '/admin/checklists',
		cap: 'checklists.edit',
		teams: ['av'],
		icon: 'list',
		label: 'Checklists',
		title: 'Checklists',
		lede: 'The steps for each job on a Sunday. Edit them here; volunteers see what you publish.'
	},
	{
		href: '/admin/events',
		cap: 'events.manage',
		icon: 'calendar',
		label: 'Events',
		title: 'Events',
		lede: 'Anything the Sunday grid cannot hold, each with its own crew: special services, weddings, band nights, shoot days.'
	},
	{
		href: '/admin/shoots',
		cap: 'shoots.manage',
		icon: 'slides',
		label: 'Shoots',
		title: 'Shoots',
		lede: 'Photo and video shoots for the Creative team: post one, see who has a spot and who has uploaded.'
	},
	{
		href: '/admin/prep',
		cap: 'prep.manage',
		icon: 'list',
		label: 'Prep',
		title: 'Sunday prep',
		lede: 'What we need for each Sunday from the preacher and others, and when it is due.'
	},
	{
		href: '/admin/prep/series',
		cap: 'prep.manage',
		icon: 'calendar',
		label: 'Sermon series',
		title: 'Sermon series',
		lede: 'Each series with its Sundays, who preaches, when the art is due and the finished artwork.'
	},
	{
		href: '/admin/prep/loop',
		cap: 'loop.manage',
		icon: 'slides',
		label: 'Announcement loop',
		title: 'Announcement loop',
		lede: 'The countdown and announcement slides the booth shows before the service, in order, with their dates.'
	},
	{
		href: '/admin/meetings',
		cap: 'meetings.edit',
		teams: ['av'],
		icon: 'calendar',
		label: 'Meetings',
		title: 'Meetings',
		lede: 'Team meetings and rehearsals. People see them in For you and say whether they can come.'
	},
	{
		href: '/admin/news',
		cap: 'news.write',
		icon: 'mail',
		label: 'Team news',
		title: 'Team news',
		lede: 'Short updates for the team instead of an email chain. They show on My Schedule.'
	},
	{
		href: '/admin/setup',
		cap: 'services.read',
		shared: true,
		icon: 'clock',
		label: 'Rota setup',
		title: 'Rota setup',
		lede: 'Services, places, times and special services.'
	},
	{
		href: '/admin/setup/jobs',
		cap: 'services.read',
		icon: 'list',
		label: 'Jobs',
		title: 'Jobs',
		lede: "Each team's jobs: names, order and arrival times."
	},
	{
		// A team added in the hub fills its coming dates here (docs/TEAMS-AS-DATA-AUDIT.md slice 6). AV
		// and Creative have their own Schedule, so nobody else is offered it.
		href: '/admin/setup/places',
		cap: 'rota.edit',
		added: true,
		icon: 'calendar',
		label: "Who's on",
		title: "Who's on",
		lede: "Who is on each of your team's jobs, date by date."
	},
	{
		// The hub's own switches, split from Rota setup (2026-12-02). Same people as before:
		// coordinators see where things stand and reindex; only admins change the switches.
		href: '/admin/switches',
		cap: 'search.manage',
		icon: 'list',
		label: 'Switches',
		title: 'Switches',
		lede: 'What is switched on in the hub, and the switches themselves: search, phone notices and the booth code.'
	},
	{
		// Booth links (docs/REFERENCE.md "Booth bridge"): reached from Switches; admins only.
		href: '/admin/setup/integrations',
		cap: 'integrations.manage',
		icon: 'list',
		label: 'Booth links',
		title: 'Booth links',
		lede: 'OBS, ProPresenter and the sound desk, read through the bridge on the booth PC. Each is off until you switch it on.'
	},
	{
		href: '/admin/draft',
		cap: 'rota.read',
		teams: ['av'],
		icon: 'slides',
		label: 'Draft rota',
		title: 'Draft rota',
		lede: 'Suggestions for open jobs, and the saved draft.'
	},
	{
		href: '/admin/worship',
		cap: 'worship.desk',
		icon: 'book',
		label: 'Worship documents',
		title: 'Worship documents',
		lede: 'The orders of worship and blocking chart from the planner, per Sunday, as they came in.'
	},
	// The worship band desk (docs/DESIGN.md "Band desk", docs/REFERENCE.md "Worship band rota"). The
	// band is not a Leaders desk (no `teams`): its own Band destination, led from the Worship workspace,
	// and every page and action checks its own capability and the hub setting `bandRota` (off: 404).
	{
		href: '/admin/worship/band',
		cap: 'band.read',
		icon: 'calendar',
		label: 'Schedule',
		title: 'Band schedule',
		lede: 'Who plays and sings each Sunday: the next eight services, seat by seat.'
	},
	{
		href: '/admin/worship/band/people',
		cap: 'band.people',
		icon: 'team',
		label: 'People',
		title: 'Band people',
		lede: 'Who is on the band, what each person plays or sings, and adding or taking someone off.'
	},
	{
		href: '/admin/worship/band/choir',
		cap: 'choir.manage',
		icon: 'team',
		label: 'Choir',
		title: 'Choir',
		lede: 'Who is in the choir, so the choir emails reach them. There is no choir rota, only the list.'
	},
	{
		href: '/admin/worship/band/enquiries',
		cap: 'band.enquiries',
		icon: 'mail',
		label: 'Sign-ups',
		title: 'Sign-ups',
		lede: 'People who would like to play in the band or sing in the choir, from the Try a Sunday form. Bring them in once they join.'
	},
	{
		href: '/admin/wiki',
		cap: 'worship.guides',
		icon: 'book',
		label: 'Guides',
		title: 'Guides',
		lede: "Write and tidy the team's guides. Every change is kept, so nothing is lost."
	},
	{
		href: '/admin/media',
		cap: 'media.upload',
		icon: 'slides',
		label: 'Pictures',
		title: 'Pictures',
		lede: 'Every photo the public pages can use. A photo needs its release on file before a page can show it.',
		note: 'A photo needs its release on file before a public page can show it.'
	},
	{
		href: '/admin/pages',
		cap: 'pages.edit',
		icon: 'book',
		label: 'Public pages',
		title: 'Public pages',
		lede: 'The pages everyone sees, from Home to Try a Sunday. Visitors see the published copy.',
		note: 'Visitors see the published copy.'
	},
	// Content (docs/CONTENT-PLAN.md): the one list of everything editable, and the hub settings.
	{
		href: '/admin/content',
		cap: 'content.list',
		icon: 'list',
		label: 'All content',
		title: 'All content',
		lede: 'Everything you can change in the hub, in one list: what it is, who changed it last and a way in.'
	},
	{
		href: '/admin/content/links',
		cap: 'training.edit',
		icon: 'list',
		label: 'Training links',
		title: 'Training links',
		lede: 'The free videos and courses people are pointed to, in lists you can add to and put in order.'
	},
	{
		href: '/admin/content/terms',
		cap: 'glossary.edit',
		icon: 'list',
		label: 'Glossary terms',
		title: 'Glossary terms',
		lede: 'Words that get a dotted underline in guides and lessons. A tap shows what they mean.'
	},
	{
		href: '/admin/content/verses',
		cap: 'verses.edit',
		icon: 'list',
		label: 'Daily verse',
		title: 'Daily verse',
		lede: 'Verses about serving, one a day, in this order. Not on any screen at the moment.',
		note: 'Not on any screen at the moment.'
	},
	{
		href: '/admin/content/field-cards',
		cap: 'fieldcards.edit',
		icon: 'list',
		label: 'Field cards',
		title: 'Field cards',
		lede: 'The Photo and Video recipe cards: settings to copy, every-shot steps and the fix list.'
	},
	{
		href: '/admin/content/shoot-templates',
		cap: 'shoots.manage',
		icon: 'list',
		label: 'Shoot templates',
		title: 'Shoot templates',
		lede: 'Starting points for Post a shoot: a name, photo or video, a shot list and the tricky bits.'
	},
	{
		href: '/admin/content/shoot-reminders',
		cap: 'shoots.manage',
		icon: 'list',
		label: 'Shoot reminders',
		title: 'Shoot reminders',
		lede: 'The notes people get before and after a shoot they hold a spot on: prepare, go, back up, upload and kit.'
	},
	{
		href: '/admin/content/staff',
		cap: 'staff.edit',
		icon: 'list',
		label: 'Church staff',
		title: 'Church staff',
		lede: 'The church staff in the team directory: name, job title and work email.'
	},
	{
		href: '/admin/content/social',
		cap: 'social.manage',
		icon: 'list',
		label: 'Social lists',
		title: 'Social lists',
		lede: 'The checklists, hooks, caption formulas and posting rules the social desk uses.'
	},
	{
		href: '/admin/content/brand',
		cap: 'brand.edit',
		icon: 'list',
		label: 'Brand kit',
		title: 'Brand kit',
		lede: 'The logos, colours, fonts, templates and voice notes everyone who makes graphics opens.'
	},
	{
		href: '/admin/clips',
		cap: 'clips.approve',
		icon: 'list',
		label: 'Clip approvals',
		title: "Clips waiting for the preacher's OK",
		lede: "Sermon clips the Creative team marked. A clip needs the preacher's OK before its post can be ready.",
		note: "A clip needs the preacher's OK before its post can be ready."
	},
	{
		href: '/admin/content/teams',
		cap: 'teams.manage',
		icon: 'list',
		label: 'Teams',
		title: 'Teams',
		lede: 'Add a team, rename it, retire it or bring it back. People and leaders are added in Roles.'
	},
	{
		href: '/admin/content/settings',
		cap: 'settings.edit',
		icon: 'list',
		// Not "Hub settings": that is the person menu's name for Content and Setup (flow audit, 2026-12-11).
		label: 'Links and checks',
		title: 'Links and checks',
		lede: 'The links people are sent to, and which trainers and orders still say "Being checked".'
	},
	{
		href: '/admin/content/order',
		cap: 'order.edit',
		icon: 'list',
		label: 'Usual order',
		title: 'The usual order of service',
		lede: "How each service usually goes, with what each booth job does at each point. This week's order of worship replaces it when it comes in.",
		note: "This week's order of worship replaces it when it comes in."
	},
	{
		href: '/admin/content/jobs',
		cap: 'pages.edit',
		icon: 'list',
		label: 'Job wording',
		title: 'Job wording',
		lede: 'What each job says on the public site: what it is, when, what you need and the button.'
	},
	{
		href: '/admin/content/minor-words',
		cap: 'minors.manage',
		teams: ['av'],
		icon: 'list',
		label: 'Under-18 consent words',
		title: 'Under-18 consent words',
		lede: 'The plain sentence under each consent switch on the under-18 card. What the hub does, not church policy.'
	},
	{
		href: '/admin/content/note',
		cap: 'news.edit',
		icon: 'list',
		label: 'Leaders note',
		title: 'A note from the leaders',
		lede: "One short note that shows on everyone's home. It opens once for each person, then folds to one line.",
		note: "It shows on everyone's home, open once for each person."
	},
	{
		href: '/admin/content/invites',
		cap: 'pages.edit',
		icon: 'list',
		label: 'Invitations',
		title: 'Invitations',
		lede: 'The "Try something new" cards on home: which job or team is looking for people, and what Social says.'
	},
	{
		// How quick the hub is on real phones and computers (#lib/vitals.ts, #lib/server/speed.ts).
		href: '/admin/speed',
		cap: 'feedback.triage',
		icon: 'clock',
		label: 'Speed',
		title: 'Speed',
		lede: "How quick the hub feels on the team's own phones and computers, page by page. Counts only: nobody is named."
	},
	{
		href: '/admin/search',
		cap: 'search.manage',
		icon: 'chart',
		label: 'Search',
		title: 'Search',
		lede: 'What people looked for and did not find, answers that did not help, and the words that mean the same thing.'
	},
	{
		href: '/admin/report',
		cap: 'report.read',
		icon: 'chart',
		label: 'Report',
		title: 'Report',
		lede: 'How the team is doing over time, in numbers you can print for the church leadership.'
	},
	{
		href: '/admin/recap',
		cap: 'recap.manage',
		teams: ['av'],
		icon: 'calendar',
		label: 'Sunday recap',
		title: 'Sunday recap',
		lede: 'What happened on a Sunday, to keep or to share as team news. Nothing is emailed.'
	},
	{
		// Team chat step 4: a 404 while the teamChat setting is off, and kept out of search then.
		href: '/admin/chat',
		cap: 'chat.oversee',
		icon: 'chart',
		label: 'Chat',
		title: 'Chat oversight',
		lede: 'Every room with its counts, open reports, and the messages taken down or hidden. Never who wrote what.'
	},
	{
		href: '/admin/health',
		cap: 'health.read',
		teams: ['av'],
		icon: 'chart',
		label: 'Rota health',
		title: 'Rota health',
		lede: 'How many Sundays each person carries, who could step in, and what would bring it down.'
	},
	{
		href: '/admin/stream',
		cap: 'stream.read',
		teams: ['av'],
		icon: 'chart',
		label: 'Stream',
		title: 'Stream report',
		lede: 'How the livestream did each Sunday: watching at the busiest moment, views after a day and a week.'
	},
	{
		href: '/admin/live',
		cap: 'live.call',
		teams: ['av'],
		icon: 'clock',
		label: 'Live runs',
		title: 'Live runs',
		lede: 'Each service that was called: the planned order against the real times, the faults and the show report.'
	},
	{
		href: '/admin/emails',
		cap: 'emails.edit',
		teams: ['av'],
		icon: 'mail',
		label: 'Emails',
		title: 'Emails',
		lede: 'Every email the hub sends: its words and picture, when it goes, and whether it is on.'
	},
	// Gear, faults and panic cards (docs/REFERENCE.md): all three live under Setup. Logs is under Insights.
	{
		href: '/admin/gear',
		cap: 'gear.manage',
		teams: ['av'],
		icon: 'list',
		label: 'Gear',
		title: 'Gear',
		lede: "The team's equipment, what each thing is for and how it is doing. Stickers print from here."
	},
	// Licensing (docs/REFERENCE.md "Licensing"): songs sit beside the worship documents they are read from
	// (Schedule), licences beside the other things the team keeps (Setup). Neither is a tab.
	{
		href: '/admin/songs',
		cap: 'songs.manage',
		teams: ['av'],
		icon: 'book',
		label: 'Song log',
		title: 'Song log',
		lede: 'Which songs were sung each Sunday, whether they were streamed or recorded, and the file for CCLI reporting.'
	},
	{
		href: '/admin/licences',
		cap: 'licences.manage',
		teams: ['av'],
		icon: 'clock',
		label: 'Licences',
		title: 'Licences',
		lede: "The team's licences and subscriptions, what each covers and when it renews. No prices or logins."
	},
	{
		href: '/admin/faults',
		cap: 'faults.manage',
		teams: ['av'],
		icon: 'clock',
		label: 'Faults',
		title: 'Faults',
		lede: 'What the team has reported as broken or playing up. Nothing here emails anyone.'
	},
	{
		href: '/admin/panic',
		cap: 'panic.edit',
		teams: ['av'],
		icon: 'book',
		label: "Something's wrong cards",
		title: "Something's wrong cards",
		lede: 'The cards operators open mid-service when something breaks. Keep each step to one short line.'
	},
	{
		href: '/admin/logs',
		cap: 'rota.read',
		teams: ['av'],
		icon: 'mail',
		label: 'Logs',
		title: 'Logs',
		lede: 'The latest problem reports, join requests, swaps and Schedule changes.'
	},
	{
		href: '/admin/people/roles',
		cap: 'roles.manage',
		icon: 'team',
		label: 'Roles',
		title: 'Roles',
		lede: 'Who may write guides and pages, who from the church may read the report, and who is on which team.'
	},
	{
		href: '/admin/people/safeguarding',
		cap: 'safeguarding.manage',
		teams: ['av'],
		icon: 'team',
		label: 'Safeguarding dates',
		title: 'Safeguarding dates',
		lede: 'When each person did a training and when it runs out. The hub only keeps dates.'
	},
	{
		href: '/admin/people/under-18',
		cap: 'minors.read',
		teams: ['av'],
		icon: 'team',
		label: 'Under 18s',
		title: 'Under 18s',
		lede: 'Everyone under 18, who has a guardian on file, the consent by use and when each turns 18.'
	},
	{
		href: '/admin/people/team',
		cap: 'teams.lead',
		icon: 'team',
		label: 'Your team',
		title: 'Your team',
		lede: 'The people on your team. You can add a member or take one off.'
	}
];

/** The pages someone with these roles may open, in order. */
export function adminPagesFor(roles: Parameters<typeof can>[0], team?: LeaderTeam): AdminPage[] {
	return adminPages.filter((p) => mayOpenPage(p, roles, team));
}

/**
 * The team a page's capability is checked for on a desk: null when the page is not on that desk,
 * undefined for a hub-wide page (no team). With no desk known (tests, someone who leads no team),
 * the page's first team.
 */
function deskScope(
	teams: readonly LeaderTeam[] | undefined,
	desk: LeaderTeam | undefined
): LeaderTeam | null | undefined {
	if (!teams) return undefined;
	if (desk) return teams.includes(desk) ? desk : null;
	return teams[0];
}

/** May open this page on this desk (its capability, for the desk's team). */
export function mayOpenPage(
	p: Pick<AdminPage, 'cap' | 'teams' | 'shared' | 'added'>,
	roles: Parameters<typeof can>[0],
	desk?: LeaderTeam
): boolean {
	if (p.added) return addedJobTeams().some((t) => can(roles, p.cap, t));
	if (p.shared && !reachesAll(roles, p.cap)) return false;
	// A desk page is its own team's: a part a hub-added team has in common with it (Shoots) never
	// opens the Creative desk itself.
	if (p.teams) roles = withoutAddedTeams(roles);
	// A page on two desks (the one Enquiries board) with no desk known opens for a lead of either.
	if (!desk && p.teams && p.teams.length > 1) return p.teams.some((t) => can(roles, p.cap, t));
	const scope = deskScope(p.teams, desk);
	return scope !== null && can(roles, p.cap, scope);
}

/** The desks a leader page sits on (AdminPage.teams), or undefined for a hub-wide page. */
export function pageTeams(pathname: string): readonly LeaderTeam[] | undefined {
	return currentAdminPage(pathname).teams;
}

/**
 * The Leaders desk the frame shows (docs/CREATIVE-SPLIT-PLAN.md "The leader model"). One team led:
 * that one. A page on exactly one of the person's desks (Schedule is AV's, the Creative Today is
 * Creative's) shows that desk, whatever is stored; a hub-wide page shows the stored choice
 * (`navLead`, nav-lead.ts), else the first team led. Undefined for someone who leads no team.
 */
export function currentLeadTeam(
	pathname: string,
	teams: readonly LeaderTeam[],
	stored: string | null | undefined
): LeaderTeam | undefined {
	if (teams.length < 2) return teams[0];
	const owners = inAdmin(pathname)
		? (pageTeams(pathname) ?? []).filter((t) => teams.includes(t))
		: [];
	if (owners.length === 1) return owners[0];
	return teams.find((t) => t === stored) ?? teams[0];
}

/**
 * The admin flags with the desk being shown added, from the page data the frame already has
 * (`adminFlags`, and `navLead`, the stored desk) and the address. What every tab strip and the
 * sidebar pass to `adminViews` and `adminGroupsFor`.
 */
export function flagsWithDesk(
	roles: Parameters<typeof leadTeamsOf>[0],
	pathname: string,
	data: { adminFlags?: AdminFlags; navLead?: string | null; navTeam?: string | null }
): AdminFlags {
	// The team workspace switch (/my/nav/team) is the one choice since leaders lead from their
	// team's own frame (lead-nav.ts); the older desk choice only fills in where it is missing.
	return {
		...(data.adminFlags ?? {}),
		team: currentLeadTeam(pathname, viewTeamsOf(roles), data.navTeam ?? data.navLead)
	};
}

/** Where a switch to a Leaders desk lands: that desk's Today. */
export function leadDeskLanding(team: LeaderTeam): string {
	return byDesk(team, { av: '/admin', creative: '/admin/creative' });
}

export function currentAdminPage(pathname: string): AdminPage {
	const path = pathname.replace(/\/+$/, '') || '/';
	return (
		[...adminPages]
			.sort((a, b) => b.href.length - a.href.length)
			.find((p) => path === p.href || path.startsWith(`${p.href}/`)) ?? adminPages[0]
	);
}

// ---- Destinations and view tabs ------------------------------------------------------
// The coordinator area has seven destinations (the sidebar and the phone bar), named like the
// team side: today, the schedule, people, learning, then looking after the site and the hub.
// Each destination holds the pages that are views of the same thing as a row of tabs. Grouping
// only: no URL moves. Every page in `adminPages` is in exactly one group, as a tab, a child of a
// tab, in the overflow, or in the group's `also` list (admin-nav.spec.ts), and a page never shows
// a tab strip with nothing selected (audit H6, docs/DESIGN.md "Frame", "Leader tabs").
//
// - A group shows at most five tabs. More views go in `overflow`, which `ui/Tabs` draws as one
//   "More" menu at the end of the row (lit, with the page's name, when you are on one of them).
// - A tab may hold `children`: sibling routes that are views of ONE page (Prep: Needed, Series,
//   Loop). The tab is lit for any of them and a second, quieter strip under the row shows them.
// - An `also` page is a sub-page: it shows no strip and a BackLink to its parent instead.
// The order matters: the phone bar takes the first three destinations the viewer may open.

export type AdminGroupKey =
	| 'today'
	| 'schedule'
	| 'band'
	| 'order'
	| 'people'
	| 'academy'
	| 'booth'
	| 'content'
	| 'insights'
	| 'setup';

type GroupIcon = AdminIcon | 'wrench' | 'music';

/**
 * The workspace a destination is led from (docs/DESIGN.md "Lead group and Hub settings"): the band
 * desk is the Worship workspace's, so its pages draw in the Worship frame with Worship's Lead
 * group lit, and the AV Team's Lead group leaves it out (2026-12-10).
 */
export type LeadSpace = 'team' | 'worship';

/** Hub switches that decide whether a page exists (it 404s while off, so its tab is not drawn). */
export type AdminSwitch = 'chat';
export type AdminFlags = Partial<Record<AdminSwitch, boolean>> & {
	/** The Leaders desk being shown (`currentLeadTeam`): tabs of other desks are left out. */
	team?: LeaderTeam;
};

interface TabDef {
	href: string;
	/** Overrides the page's own label on the tab. */
	label?: string;
	hideFrom?: Capability;
	/** The tab is drawn only while this hub switch is on. */
	needs?: AdminSwitch;
	/** Views of one page: the tab opens the first one the viewer may open. */
	children?: { href: string; label?: string; needs?: AdminSwitch }[];
	/**
	 * Opens on the first view this person may open when they may not open the first one (Hub use:
	 * a worship leader has Chat oversight but not Feedback). Opt-in only: a blanket fallback would
	 * give a team lead a second way to Your team (docs/LEADER-PAGES-PLAN.md "Nav code changes").
	 */
	firstOpenable?: true;
}

interface GroupDef {
	key: AdminGroupKey;
	label: string;
	/** One line on what the destination is for, under its name in the phone More sheet. */
	blurb?: string;
	icon: GroupIcon;
	/** Sidebar section: the weekly running of the team, or looking after the hub. */
	section: 'run' | 'manage';
	/** Led from the Worship workspace (LeadSpace); left out, the team workspace. */
	space?: LeadSpace;
	/** The tabs, in order (five at most). */
	tabs: TabDef[];
	/** More views, behind the row's "More" menu. */
	overflow?: TabDef[];
	/**
	 * Sub-pages of this destination: they light it in the sidebar, show no tab strip and carry a
	 * BackLink to their `parents` entry (else the destination's first tab).
	 */
	also?: string[];
	parents?: Record<string, string>;
	/**
	 * An `also` page that opens the destination for someone who may open none of its tabs (a team
	 * lead has no People tab but has Your team). Without a door, a destination with no openable
	 * tab is not drawn.
	 */
	door?: string;
}

/**
 * The leaders' Schedule pages, moved to the full rota's Edit switch (2026-12-11): each answers 308
 * there for anyone who may open the team area, so All leader pages leaves them out for them.
 */
const MOVED_TO_ROTA = ['/admin/schedule', '/admin/creative/schedule'];

const CONTENT_PAGES = [
	'/admin/content/settings',
	'/admin/content/teams',
	'/admin/content/links',
	'/admin/content/terms',
	'/admin/content/verses',
	'/admin/content/field-cards',
	'/admin/content/staff',
	'/admin/content/shoot-templates',
	'/admin/content/shoot-reminders',
	'/admin/content/social',
	'/admin/content/brand',
	'/admin/content/order',
	'/admin/content/jobs',
	'/admin/content/note',
	'/admin/content/minor-words',
	'/admin/content/invites',
	// The pack a newcomer reads before their first Sunday: words, so an editor here (2026-12-11).
	'/admin/first-sunday'
];

const GROUPS: GroupDef[] = [
	// Church staff have no Overview: for them this destination is the church overview.
	{
		key: 'today',
		label: 'Today',
		blurb: 'What needs you, and Sunday as it runs',
		icon: 'home',
		section: 'run',
		// Church overview is a tab only for people who cannot read the rota (church staff): for
		// them it is the landing page. Coordinators reach it by link or search. Prep took the
		// Today slot (not Content): it is weekly running with due dates and its own Needs you row,
		// not something you edit now and then.
		tabs: [
			{ href: '/admin' },
			{ href: '/admin/creative' },
			{ href: '/admin/staff', hideFrom: 'rota.read' },
			// The Sunday record: the recap and the live runs it is made from, two views of one page.
			// Both are shelved (sunday-shelf.ts), so no tab and no row on All leader pages for now.
			{
				href: '/admin/recap',
				label: 'Recap',
				children: [
					{ href: '/admin/recap', label: 'Recap' },
					{ href: '/admin/live', label: 'Live runs' }
				]
			},
			{ href: '/admin/requests', label: 'Requests' },
			{
				href: '/admin/prep',
				label: 'Prep',
				children: [
					{ href: '/admin/prep', label: 'Needed' },
					{ href: '/admin/prep/series', label: 'Series' },
					{ href: '/admin/prep/loop', label: 'Loop' }
				]
			},
			// Weekly leader work lives in the team's own Lead group, not Hub settings (flow audit,
			// Nathan 2026-12-11, docs/LEADER-PAGES-PLAN.md): the news, and Creative's own emails.
			{ href: '/admin/news', label: 'Team news' },
			{ href: '/admin/creative/emails', label: 'Emails' }
		],
		// The index of every leader page: a sub-page of Today, linked from the sidebar foot and More.
		// The clip OK is a sub-page too (it needs only clips.approve); its header's way back is the
		// person's own Overview.
		also: ['/admin/all', '/admin/clips'],
		parents: { '/admin/all': '/admin' }
	},
	{
		key: 'schedule',
		label: 'Schedule',
		blurb: 'Sundays, the draft and away dates',
		icon: 'calendar',
		section: 'run',
		// Events, the shoot board and meetings are views of "what is on off the Sunday grid" (the
		// shoot board gave its tab to Events, Nathan 2026-12-03; meetings joined 2026-12-11). The
		// Sundays themselves are the full rota's Edit switch (SCHEDULE_DESK, the Lead group's Plan
		// Sundays): the old Schedule pages answer 308 there for anyone with the team area, and stay
		// sub-pages here only for someone off the Roster (docs/LEADER-PAGES-PLAN.md step 2).
		tabs: [
			{ href: '/admin/draft' },
			{
				href: '/admin/events',
				children: [
					{ href: '/admin/events', label: 'All events' },
					{ href: '/admin/shoots' },
					{ href: '/admin/meetings' }
				]
			}
		],
		also: [...MOVED_TO_ROTA],
		parents: { '/admin/schedule': '/admin/draft', '/admin/creative/schedule': '/admin/events' }
	},
	{
		key: 'people',
		label: 'People',
		blurb: 'The roster, new people and roles',
		icon: 'team',
		section: 'run',
		// New people is a view of People; one Enquiries board serves both desks, the workspace
		// picking whose cards it shows (docs/LEADER-PAGES-PLAN.md step 3).
		tabs: [
			{
				href: '/admin/people',
				label: 'People',
				children: [{ href: '/admin/people', label: 'Everyone' }, { href: '/admin/new-people' }]
			},
			{ href: '/admin/creative/people' },
			{ href: '/admin/enquiries' },
			// Your team is the team lead's way in: a lead has no Roles tab but opens this one.
			{
				href: '/admin/people/roles',
				label: 'Roles and teams',
				children: [{ href: '/admin/people/roles' }, { href: '/admin/people/team' }]
			}
		],
		overflow: [
			{
				href: '/admin/people/safeguarding',
				label: 'Safeguarding',
				children: [
					{ href: '/admin/people/safeguarding', label: 'Training dates' },
					{ href: '/admin/people/under-18', label: 'Under 18s' },
					{ href: '/admin/people/children' }
				]
			},
			// Your team for a lead who also has tabs here (a Creative lead: Creative rota, Enquiries).
			// Admins reach it beside Roles; a lead with no tab here gets it as the door, as before.
			{ href: '/admin/people/team', hideFrom: 'roles.manage' }
		],
		door: '/admin/people/team'
	},
	{
		key: 'academy',
		label: 'Academy',
		blurb: 'Training, paths and courses',
		icon: 'route',
		section: 'run',
		// Courses and Job paths are the lessons someone works through; Guides and Checklists what
		// they read on the day: two places of two views each (docs/LEADER-PAGES-PLAN.md step 4).
		tabs: [
			{ href: '/admin/training' },
			{
				href: '/admin/courses',
				children: [{ href: '/admin/courses' }, { href: '/admin/paths', label: 'Job paths' }]
			},
			{
				href: '/admin/wiki',
				children: [{ href: '/admin/wiki' }, { href: '/admin/checklists' }]
			}
		],
		// The reviewers' list is reached from Courses; worship leaders may open it without Courses.
		// Assigned learning is a sub-page of Training (a header button there, a back link here):
		// Training has a view switch of its own, so a chip row of views made three rows of navigation.
		also: ['/admin/courses/review', '/admin/training/assigned'],
		parents: {
			'/admin/courses/review': '/admin/courses',
			'/admin/training/assigned': '/admin/training'
		}
	},
	// The booth (2026-12-11, docs/LEADER-PAGES-PLAN.md step 5): gear, what is broken and the help
	// card an operator opens when it breaks are the AV team's weekly kit, so they sit in the AV Lead
	// group instead of Hub settings. One place of three views; every page is on the AV desk only.
	{
		key: 'booth',
		label: 'Booth',
		blurb: 'Gear, faults and help cards',
		icon: 'wrench',
		section: 'run',
		tabs: [
			{
				href: '/admin/gear',
				children: [{ href: '/admin/gear' }, { href: '/admin/faults' }, { href: '/admin/panic' }]
			}
		]
	},
	// The band desk (2026-12-10): its own destination, led from the Worship workspace, so a worship
	// leader finds it under Worship's Lead group instead of inside AV's Plan Sundays. Five views as
	// tabs (they were a second strip under one "Band" tab: three rows of navigation).
	{
		key: 'band',
		label: 'Band',
		blurb: 'The band rota, people, choir and sign-ups',
		icon: 'music',
		section: 'run',
		space: 'worship',
		// Two places (docs/LEADER-PAGES-PLAN.md step 4): the band rota and the
		// band's people (players and singers, the choir list, sign-ups from the Try a Sunday form).
		tabs: [
			{ href: '/admin/worship/band', label: 'Band rota' },
			{
				href: '/admin/worship/band/people',
				label: 'Band people',
				children: [
					{ href: '/admin/worship/band/people', label: 'People' },
					{ href: '/admin/worship/band/choir', label: 'Choir' },
					{ href: '/admin/worship/band/enquiries', label: 'Sign-ups' }
				]
			}
		]
	},
	// The planner's files and the way to the usual order: the worship side's weekly work, so they sit
	// in the Worship Lead group beside the band (flow audit 2026-12-11, Worship 7), not in AV's
	// Plan Sundays. Everyone else finds the page on All leader pages and from its Needs you row.
	{
		key: 'order',
		label: 'Order of worship',
		blurb: "This Sunday's files and the usual order",
		icon: 'book',
		section: 'run',
		space: 'worship',
		tabs: [{ href: '/admin/worship' }]
	},
	{
		key: 'content',
		label: 'Content',
		blurb: 'Pages, news, pictures and guides',
		icon: 'slides',
		section: 'manage',
		tabs: [
			{ href: '/admin/content' },
			{ href: '/admin/pages' },
			{ href: '/admin/media' },
			{ href: '/admin/emails', label: 'Email words' }
		],
		// The edit pages All content lists: each is a sub-page with a way back to that list.
		also: CONTENT_PAGES,
		parents: Object.fromEntries(CONTENT_PAGES.map((h) => [h, '/admin/content']))
	},
	{
		key: 'insights',
		label: 'Insights',
		blurb: 'Reports, rota health and the stream',
		icon: 'chart',
		section: 'manage',
		// Rota health leads, so the Lead group's "Team health" opens the team's own numbers on each
		// desk (Creative's on Creative, flow audit 2026-12-11); the report is hub-wide and AV's.
		// Step 5 of docs/LEADER-PAGES-PLAN.md: the stream report is a report, and Feedback, Search,
		// Speed and Chat oversight are all "how the hub is working for people" (Hub use), which
		// empties "More".
		tabs: [
			{ href: '/admin/health' },
			{ href: '/admin/creative/health' },
			{
				href: '/admin/report',
				children: [{ href: '/admin/report' }, { href: '/admin/stream' }]
			},
			{
				href: '/admin/feedback',
				label: 'Hub use',
				firstOpenable: true,
				children: [
					{ href: '/admin/feedback' },
					{ href: '/admin/search' },
					{ href: '/admin/speed' },
					// Team chat oversight: a 404 while teamChat is off, so no view then.
					{ href: '/admin/chat', needs: 'chat' }
				]
			},
			// Logs moved here from Setup (2026-12-02): it is a record of what happened.
			{ href: '/admin/logs' }
		]
	},
	{
		key: 'setup',
		label: 'Setup',
		blurb: 'Rota setup, switches and licensing',
		icon: 'wrench',
		section: 'manage',
		// Gear, Faults and Help cards moved to the AV team's Booth (2026-12-11); Licensing is a tab.
		tabs: [
			{ href: '/admin/setup' },
			{ href: '/admin/switches' },
			{
				href: '/admin/songs',
				label: 'Licensing',
				children: [{ href: '/admin/songs' }, { href: '/admin/licences' }]
			}
		],
		// Booth links is a sub-page of Switches (its Booth group opens it), with a way back: a
		// chip row under the tabs made three layers of navigation on one page (2026-12-05).
		also: ['/admin/setup/integrations', '/admin/setup/jobs', '/admin/setup/places'],
		parents: {
			'/admin/setup/integrations': '/admin/switches',
			'/admin/setup/jobs': '/admin/setup',
			'/admin/setup/places': '/admin/setup/jobs'
		}
	}
];

export interface AdminTab {
	href: string;
	label: string;
	cap: Capability;
	/** The desks the tab's page sits on (AdminPage.teams). */
	teams?: LeaderTeam[];
	/** Not a tab for anyone who has this capability (they have a better way in). */
	hideFrom?: Capability;
	needs?: AdminSwitch;
	/** Opens on the first view the person may open (the group definition's firstOpenable). */
	firstOpenable?: true;
	/** Views of one page, when this tab holds more than one (all of them, whoever is looking). */
	children?: AdminTab[];
}

export interface AdminGroup {
	key: AdminGroupKey;
	label: string;
	blurb?: string;
	icon: GroupIcon;
	section: 'run' | 'manage';
	/** Led from the Worship workspace; undefined for the team workspace (GroupDef.space). */
	space?: LeadSpace;
	/** Where the destination opens: its first tab this person may open. */
	href: string;
	/** The tabs this person may open. */
	tabs: AdminTab[];
	/** Views behind "More", the ones this person may open. */
	overflow: AdminTab[];
	/** Sub-pages of this destination (see GroupDef.also). */
	also: string[];
	parents: Record<string, string>;
	/** See GroupDef.door. */
	door?: string;
}

const pageByHref = new Map(adminPages.map((p) => [p.href, p]));
const pageOf = (href: string) => {
	const p = pageByHref.get(href);
	if (!p) throw new Error(`admin-nav: no page for ${href}`);
	return p;
};

function makeTab(t: TabDef): AdminTab {
	const own = pageOf(t.href);
	const kids = t.children?.map((c) => {
		const p = pageOf(c.href);
		return { href: p.href, label: c.label ?? p.label, cap: p.cap, teams: p.teams, needs: c.needs };
	});
	return {
		href: own.href,
		label: t.label ?? own.label,
		cap: own.cap,
		teams: own.teams,
		hideFrom: t.hideFrom,
		needs: t.needs,
		firstOpenable: t.firstOpenable,
		children: kids && kids.length > 1 ? kids : undefined
	};
}

/** Every group with all its tabs, whoever is looking (for tests). */
export const adminGroupsAll: AdminGroup[] = GROUPS.map((g) => {
	const tabs = g.tabs.map(makeTab);
	const overflow = (g.overflow ?? []).map(makeTab);
	const also = g.also ?? [];
	for (const href of also) pageOf(href);
	return {
		key: g.key,
		label: g.label,
		blurb: g.blurb,
		icon: g.icon,
		section: g.section,
		space: g.space,
		href: tabs[0].href,
		tabs,
		overflow,
		also,
		parents: g.parents ?? {},
		door: g.door
	};
});

/** The hrefs a tab stands for: its own and its children's. */
export const tabHrefs = (t: AdminTab) => [t.href, ...(t.children ?? []).map((c) => c.href)];

/** A tab as this person sees it, or null: only the views they may open. */
function openable(
	t: AdminTab,
	roles: Parameters<typeof can>[0],
	flags: AdminFlags | undefined
): AdminTab | null {
	if (t.hideFrom && can(roles, t.hideFrom)) return null;
	// Shelved (sunday-shelf.ts): no tab; the page opens by address with a way back (adminViews).
	if (SHELVED_ADMIN.includes(t.href)) return null;
	if (t.needs && flags && flags[t.needs] === false) return null;
	// A tab needs its own page's capability (its first view), for the desk's team when the page
	// sits on desks; a tab of another desk is left out. The other views are extras.
	const kids = t.children?.filter(
		(c) => mayOpenPage(c, roles, flags?.team) && !(c.needs && flags && flags[c.needs] === false)
	);
	if (!mayOpenPage(t, roles, flags?.team)) {
		// Opt-in: open on the first view this person may open (Hub use), keeping the tab's name.
		if (!t.firstOpenable || !kids?.length) return null;
		const [first] = kids;
		return { ...t, href: first.href, cap: first.cap, children: kids.length > 1 ? kids : undefined };
	}
	if (!kids) return t;
	return { ...t, children: kids.length > 1 ? kids : undefined };
}

/**
 * The destinations someone with these roles may open, each with only the tabs they may open.
 * `flags` says which hub switches are on (layout data `adminFlags`); left out, nothing is hidden
 * for being off (tests, the index). A destination led from the Worship workspace (Band) is left
 * out for someone who cannot enter Worship (a Creative-only leader reads the band but does not
 * lead it: flow audit, 2026-12-11); All leader pages still lists it (`adminIndex`).
 */
export function adminGroupsFor(roles: Parameters<typeof can>[0], flags?: AdminFlags): AdminGroup[] {
	const worship = can(roles, 'worship.enter');
	// The order of worship is a read for church staff, who have no Worship workspace: kept.
	return groupsOpenable(roles, flags).filter(
		(g) => worship || g.space !== 'worship' || g.key === 'order'
	);
}

/** Every destination with the tabs this person may open, Band included. */
function groupsOpenable(roles: Parameters<typeof can>[0], flags?: AdminFlags): AdminGroup[] {
	return (
		adminGroupsAll
			.map((g) => {
				const tabs = g.tabs.map((t) => openable(t, roles, flags)).filter((t): t is AdminTab => !!t);
				const overflow = g.overflow
					.map((t) => openable(t, roles, flags))
					.filter((t): t is AdminTab => !!t);
				// No tab to open: the group's door page, when this person may open it (a door that is
				// also listed under More, for a lead who has tabs here, stays a door when it is all).
				const door =
					!tabs.length &&
					overflow.every((t) => t.href === g.door) &&
					g.door &&
					mayOpenPage(pageOf(g.door), roles, flags?.team)
						? g.door
						: null;
				return {
					...g,
					tabs,
					overflow: door ? [] : overflow,
					href: tabs[0]?.href ?? (door ? null : overflow[0]?.href) ?? door ?? g.href,
					door: door ?? undefined
				};
			})
			.filter((g) => g.tabs.length > 0 || g.overflow.length > 0 || g.door)
			// A destination that is only a door (a team lead's People) goes last, so the workspace
			// still opens on the page the person's role is mostly for (a worship leader's guides).
			.sort((a, b) => Number(!!a.door) - Number(!!b.door))
	);
}

/** The destination a coordinator page belongs to. */
export function adminGroupOf(pathname: string): AdminGroupKey {
	const href = currentAdminPage(pathname).href;
	return (
		adminGroupsAll.find(
			(g) =>
				[...g.tabs, ...g.overflow].some((t) => tabHrefs(t).includes(href)) || g.also.includes(href)
		)?.key ?? 'today'
	);
}

/** What the page header draws for the current page: tabs, "More", the second strip or a way back. */
export interface AdminViews {
	tabs: AdminTab[];
	overflow: AdminTab[];
	/** The href of the lit tab (in `tabs` or `overflow`); empty for a sub-page (no strip). */
	current: string;
	/** Views of the lit tab's one page, when it has several (a second strip), and the lit one. */
	children: AdminTab[];
	childCurrent: string;
	/** A sub-page's way back (no strip is drawn). */
	back: { href: string; label: string } | null;
}

export function adminViews(
	roles: Parameters<typeof can>[0],
	pathname: string,
	flags?: AdminFlags
): AdminViews {
	const href = currentAdminPage(pathname).href;
	const g = groupsOpenable(roles, flags).find((x) => x.key === adminGroupOf(pathname));
	const none: AdminViews = {
		tabs: [],
		overflow: [],
		current: '',
		children: [],
		childCurrent: '',
		back: null
	};
	if (!g) return none;
	const lit = [...g.tabs, ...g.overflow].find((t) => tabHrefs(t).includes(href));
	if (lit)
		return {
			tabs: g.tabs,
			overflow: g.overflow,
			current: lit.href,
			children: lit.children ?? [],
			childCurrent: lit.children ? href : '',
			back: null
		};
	// An `also` page: a way back to its parent, no strip.
	const parent = g.parents[href] ?? g.tabs[0]?.href ?? g.overflow[0]?.href;
	const p = parent ? pageByHref.get(parent) : undefined;
	return {
		...none,
		back:
			p && p.href !== href && mayOpenPage(p, roles, flags?.team)
				? { href: p.href, label: p.label }
				: null
	};
}

/** A leader page led from the Worship workspace (the band desk). */
export function isWorshipLeadPage(pathname: string): boolean {
	if (!inAdmin(pathname)) return false;
	const key = adminGroupOf(pathname);
	return adminGroupsAll.find((g) => g.key === key)?.space === 'worship';
}

/** The pathname is inside the coordinator area. */
export function inAdmin(pathname: string): boolean {
	return pathname === '/admin' || pathname.startsWith('/admin/');
}

export interface AdminIndexGroup {
	key: AdminGroupKey;
	label: string;
	blurb?: string;
	rows: AdminIndexRow[];
}

export interface AdminIndexRow {
	href: string;
	label: string;
	lede: string;
	/** The other views of the same page, by name ("Series", "Loop"). */
	views: string[];
	/**
	 * The team a per-team page is for, named on its row when the index shows more than one team
	 * (someone with no workspace of their own): "Overview" twice must say which is which.
	 */
	team: 'av' | 'creative' | 'worship' | null;
}

/**
 * Every leader place someone may open, by destination (the /admin/all index; docs/LEADER-PAGES-PLAN.md
 * "How we count"). One row per place: a tab and its views are one row, the views named under it;
 * then the ones behind "More", then the destination's sub-pages. A page is listed once, under the
 * destination that owns it; the index itself, the content editors (beside All content) and the
 * shelved pages (sunday-shelf.ts) are left out. Pass the frame's desk (`flagsWithDesk`) so the
 * index shows the workspace the person stands in, like every tab strip.
 */
export function adminIndex(
	roles: Parameters<typeof can>[0],
	flags?: AdminFlags
): AdminIndexGroup[] {
	const seen = new Set<string>([
		'/admin/all',
		...CONTENT_PAGES,
		...SHELVED_ADMIN,
		...(can(roles, 'team.enter') ? MOVED_TO_ROTA : [])
	]);
	const off = (needs?: AdminSwitch) => !!needs && flags?.[needs] === false;
	const open = (href: string) => {
		if (seen.has(href) || !mayOpenPage(pageOf(href), roles, flags?.team)) return false;
		seen.add(href);
		return true;
	};
	const row = (href: string, label: string, views: string[]): AdminIndexRow => ({
		href,
		label,
		lede: pageOf(href).lede,
		views,
		team: flags?.team ? null : pageTeam(href)
	});
	const out: AdminIndexGroup[] = [];
	for (const g of adminGroupsAll) {
		const rows: AdminIndexRow[] = [];
		for (const t of [...g.tabs, ...g.overflow]) {
			if (off(t.needs)) continue;
			// A tab stands for its own page and its views: the first one the person may open leads.
			const views = [
				{ href: t.href, label: t.label },
				...(t.children ?? []).filter((c) => !off(c.needs) && c.href !== t.href)
			].filter((v) => open(v.href));
			if (!views.length) continue;
			const [lead, ...rest] = views;
			rows.push(
				row(
					lead.href,
					lead.href === t.href ? t.label : (lead.label ?? pageOf(lead.href).label),
					rest.map((v) => v.label ?? pageOf(v.href).label)
				)
			);
		}
		for (const h of g.also) if (open(h)) rows.push(row(h, pageOf(h).label, []));
		if (rows.length) out.push({ key: g.key, label: g.label, blurb: g.blurb, rows });
	}
	return out;
}

/**
 * The team a leader page belongs to, for its header's team chip (DESIGN.md "Which team a page is
 * for"): a page on one desk only (`teams` with one entry) or in a destination led from one
 * workspace (the band desk, `space: 'worship'`). Null for a hub-wide page (Content, Roles,
 * Insights), which belongs to every team.
 */
export function pageTeam(pathname: string): 'av' | 'creative' | 'worship' | null {
	const path = pathname.replace(/\/+$/, '') || '/';
	const p = currentAdminPage(path);
	// currentAdminPage falls back to Overview, and every leader address starts with /admin: only
	// Overview itself is Overview, so an address it does not know (or All leader pages) has no team.
	if (p.href === '/admin' ? path !== '/admin' : !path.startsWith(`${p.href}/`) && path !== p.href)
		return null;
	if (p.teams?.length === 1) return p.teams[0];
	const g = adminGroupsAll.find(
		(x) =>
			x.space === 'worship' &&
			[...x.tabs, ...x.overflow].some(
				(t) => t.href === p.href || t.children?.some((c) => c.href === p.href)
			)
	);
	return g ? 'worship' : null;
}
