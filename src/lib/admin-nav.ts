// The coordinator area's pages, in sub-navigation order. `cap` decides who sees each one
// (the page's own load checks the same capability).
import { can, type Capability } from '#lib/capabilities.js';

export interface AdminPage {
	href: string;
	label: string;
	title: string;
	lede: string;
	/** Icon beside the label in the sub-navigation. */
	icon: AdminIcon;
	/** Who may open it (CAPABILITIES in #lib/capabilities.ts). */
	cap: Capability;
}

export type AdminIcon =
	'home' | 'calendar' | 'team' | 'route' | 'list' | 'clock' | 'slides' | 'mail' | 'book' | 'chart';

export const adminPages: AdminPage[] = [
	{
		href: '/admin',
		// Editors and church staff are sent on to their own page (+page.server.ts).
		cap: 'rota.read',
		icon: 'home',
		label: 'Overview',
		title: 'Leaders',
		lede: 'What needs you first, then the next Sunday and how the team is doing.'
	},
	{
		href: '/admin/staff',
		cap: 'staff.overview',
		icon: 'calendar',
		label: 'Church overview',
		title: 'Church overview',
		lede: 'This Sunday, the jobs still open and how the team is doing. Nothing here can be changed.'
	},
	{
		href: '/admin/schedule',
		cap: 'rota.read',
		icon: 'calendar',
		label: 'Schedule',
		title: 'Schedule',
		lede: 'Pick a name for any job and press Save. It goes straight into the rota Sheet.'
	},
	{
		// Only while AWAY_HUB is on (404 otherwise); reached from "Needs you" and the Schedule.
		href: '/admin/away',
		cap: 'rota.read',
		icon: 'calendar',
		label: 'Away check',
		title: 'Away check',
		lede: 'Where the hub and the rota Sheet disagree about who is away. Nothing changes on its own.'
	},
	{
		href: '/admin/roster',
		cap: 'rota.read',
		icon: 'team',
		label: 'Roster',
		title: 'Roster',
		lede: 'Everyone on the Roster tab, with how they like to be reached.'
	},
	{
		href: '/admin/enquiries',
		cap: 'enquiries.read',
		icon: 'mail',
		label: 'Enquiries',
		title: 'Enquiries',
		lede: 'People who asked to try a Sunday. Move a card as things go; nobody is emailed.'
	},
	{
		href: '/admin/training',
		cap: 'rota.read',
		icon: 'route',
		label: 'Training',
		title: 'Training',
		lede: 'Who can do each job. Changes go to the Training tab.'
	},
	{
		href: '/admin/training/assigned',
		cap: 'learning.assign',
		icon: 'route',
		label: 'Assigned learning',
		title: 'Assigned learning',
		lede: 'Give a course, guide, path or link to people. They see it in the Academy; nothing on the Training tab changes.'
	},
	{
		href: '/admin/people',
		cap: 'rota.read',
		icon: 'team',
		label: 'People',
		title: 'People',
		lede: 'Everyone on the rota, one page each: jobs, learning, Sundays and how to reach them.'
	},
	{
		href: '/admin/new-people',
		cap: 'newcomers.manage',
		icon: 'team',
		label: 'New people',
		title: 'New people',
		lede: 'Everyone in their first eight weeks, and what would help each of them next.'
	},
	{
		href: '/admin/first-sunday',
		cap: 'firstSunday.edit',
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
		lede: 'Lessons and a short quiz for each topic. Edit them here; volunteers see what you publish.'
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
		lede: 'Short updates for the team instead of an email chain. They show on My Sundays.'
	},
	{
		href: '/admin/setup',
		cap: 'rota.read',
		icon: 'clock',
		label: 'Rota setup',
		title: 'Rota setup',
		lede: 'Service times, the next swap date and special services, from the Setup tab.'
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
		// Booth links (README "Booth bridge"): reached from Switches; admins only.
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
		icon: 'slides',
		label: 'Draft rota',
		title: 'Draft rota',
		lede: 'Suggestions for open jobs, and the draft the Sheet has made.'
	},
	{
		href: '/admin/worship',
		cap: 'staff.overview',
		icon: 'book',
		label: 'Worship documents',
		title: 'Worship documents',
		lede: 'The orders of worship and blocking chart from the planner, per Sunday, as they came in.'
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
		lede: 'Every photo the public pages can use. A photo needs its release on file before a page can show it.'
	},
	{
		href: '/admin/pages',
		cap: 'pages.edit',
		icon: 'book',
		label: 'Public pages',
		title: 'Public pages',
		lede: 'The pages everyone sees, from Home to Try a Sunday. Visitors see the published copy.'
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
		lede: 'The verses beside the greeting on My Sundays, one a day, in this order.'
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
		href: '/admin/content/social/clips',
		cap: 'clips.approve',
		icon: 'list',
		label: 'Clip approvals',
		title: "Clips waiting for the preacher's OK",
		lede: "Sermon clips the Creative team marked. A clip needs the preacher's OK before its post can be ready."
	},
	{
		href: '/admin/content/settings',
		cap: 'settings.edit',
		icon: 'list',
		label: 'Hub settings',
		title: 'Hub settings',
		lede: 'The links people are sent to, and which trainers and orders still say "Being checked".'
	},
	{
		href: '/admin/content/order',
		cap: 'order.edit',
		icon: 'list',
		label: 'Usual order',
		title: 'The usual order of service',
		lede: "How each service usually goes, with what each booth job does at each point. This week's order of worship replaces it when it comes in."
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
		lede: "One short note that shows on everyone's home. It opens once for each person, then folds to one line."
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
		icon: 'chart',
		label: 'Rota health',
		title: 'Rota health',
		lede: 'How many Sundays each person carries, who could step in, and what would bring it down.'
	},
	{
		href: '/admin/stream',
		cap: 'stream.read',
		icon: 'chart',
		label: 'Stream',
		title: 'Stream report',
		lede: 'How the livestream did each Sunday: watching at the busiest moment, views after a day and a week.'
	},
	{
		href: '/admin/live',
		cap: 'live.call',
		icon: 'clock',
		label: 'Live runs',
		title: 'Live runs',
		lede: 'Each service that was called: the planned order against the real times, the faults and the show report.'
	},
	{
		href: '/admin/emails',
		cap: 'emails.edit',
		icon: 'mail',
		label: 'Emails',
		title: 'Emails',
		lede: 'The new, shorter emails: change their words and see them with real rota data. Nothing is sent from here.'
	},
	// Gear, faults and panic cards (README): all three live under Setup. Logs is under Insights.
	{
		href: '/admin/gear',
		cap: 'gear.manage',
		icon: 'list',
		label: 'Gear',
		title: 'Gear',
		lede: "The team's equipment, what each thing is for and how it is doing. Stickers print from here."
	},
	// Licensing (README "Licensing"): songs sit beside the worship documents they are read from
	// (Schedule), licences beside the other things the team keeps (Setup). Neither is a tab.
	{
		href: '/admin/songs',
		cap: 'songs.manage',
		icon: 'book',
		label: 'Song log',
		title: 'Song log',
		lede: 'Which songs were sung each Sunday, whether they were streamed or recorded, and the file for CCLI reporting.'
	},
	{
		href: '/admin/licences',
		cap: 'licences.manage',
		icon: 'clock',
		label: 'Licences',
		title: 'Licences',
		lede: "The team's licences and subscriptions, what each covers and when it renews. No prices or logins."
	},
	{
		href: '/admin/faults',
		cap: 'faults.manage',
		icon: 'clock',
		label: 'Faults',
		title: 'Faults',
		lede: 'What the team has reported as broken or playing up. Nothing here emails anyone or touches the Sheet.'
	},
	{
		href: '/admin/panic',
		cap: 'panic.edit',
		icon: 'book',
		label: 'Help cards',
		title: 'Help cards',
		lede: 'The cards operators open mid-service when something breaks. Keep each step to one short line.'
	},
	{
		href: '/admin/logs',
		cap: 'rota.read',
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
		icon: 'team',
		label: 'Safeguarding dates',
		title: 'Safeguarding dates',
		lede: 'When each person did a training and when it runs out. The hub only keeps dates.'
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
export function adminPagesFor(roles: Parameters<typeof can>[0]): AdminPage[] {
	return adminPages.filter((p) => can(roles, p.cap));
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
// only: no URL moves. Every page in `adminPages` is in exactly one group, as a tab or in the
// group's `also` list (admin-nav.spec.ts).
// The order matters: the phone bar takes the first three the viewer may open.

export type AdminGroupKey =
	'today' | 'schedule' | 'people' | 'academy' | 'content' | 'insights' | 'setup';

type GroupIcon = AdminIcon | 'wrench';

interface GroupDef {
	key: AdminGroupKey;
	label: string;
	/** One line on what the destination is for, under its name in the phone More sheet. */
	blurb?: string;
	icon: GroupIcon;
	/** Sidebar section: the weekly running of the team, or looking after the hub. */
	section: 'run' | 'manage';
	/** The pages, in tab order. `label` overrides the page's own label on the tab. */
	tabs: { href: string; label?: string; hideFrom?: Capability }[];
	/**
	 * Pages that belong to this destination and light it in the sidebar but are not tabs (a
	 * destination holds five tabs at most): they are reached by a link from a page of the group.
	 */
	also?: string[];
	/**
	 * An `also` page that opens the destination for someone who may open none of its tabs (a team
	 * lead has no People tab but has Your team). Without a door, a destination with no openable
	 * tab is not drawn.
	 */
	door?: string;
}

const GROUPS: GroupDef[] = [
	// Church staff have no Overview: for them this destination is the church overview.
	{
		key: 'today',
		label: 'Today',
		blurb: 'What needs you, and Sunday as it runs',
		icon: 'home',
		section: 'run',
		// Church overview is a tab only for people who cannot read the rota (church staff): for
		// them it is the landing page. Coordinators reach it by link or search.
		tabs: [
			{ href: '/admin' },
			{ href: '/admin/staff', hideFrom: 'rota.read' },
			{ href: '/admin/live' },
			{ href: '/admin/recap', label: 'Recap' },
			{ href: '/admin/requests', label: 'Requests' }
		],
		// Today holds five tabs already (the most a group may have), so Sunday prep lights Today
		// without being a tab: it is reached from its Needs you row and search. Series and the
		// loop are linked from the Prep page's header.
		also: ['/admin/prep', '/admin/prep/series', '/admin/prep/loop']
	},
	{
		key: 'schedule',
		label: 'Schedule',
		blurb: 'Sundays, the draft and away dates',
		icon: 'calendar',
		section: 'run',
		tabs: [
			{ href: '/admin/schedule', label: 'Sundays' },
			{ href: '/admin/draft' },
			{ href: '/admin/worship' },
			{ href: '/admin/events' },
			{ href: '/admin/meetings' }
		],
		// The shoot board gave its tab to Events (Nathan, 2026-12-03): Events lists the shoots and
		// links to the board, which opens from there. The Away check (AWAY_HUB on) is reached
		// from "Needs you", not a sixth tab.
		also: ['/admin/shoots', '/admin/away', '/admin/songs']
	},
	{
		key: 'people',
		label: 'People',
		blurb: 'The roster, new people and roles',
		icon: 'team',
		section: 'run',
		tabs: [
			{ href: '/admin/people', label: 'Everyone' },
			{ href: '/admin/new-people' },
			{ href: '/admin/roster' },
			{ href: '/admin/enquiries' },
			{ href: '/admin/people/roles' }
		],
		// Reached from New people and All content, not a sixth tab (Nathan, 2026-12-01). Your team
		// is the team lead's way in: a lead has no People tab, so it is the destination's door.
		also: ['/admin/first-sunday', '/admin/people/team', '/admin/people/safeguarding'],
		door: '/admin/people/team'
	},
	{
		key: 'academy',
		label: 'Academy',
		blurb: 'Training, paths and courses',
		icon: 'route',
		section: 'run',
		tabs: [
			{ href: '/admin/training' },
			{ href: '/admin/paths', label: 'Job paths' },
			{ href: '/admin/courses' },
			{ href: '/admin/wiki' },
			{ href: '/admin/checklists' }
		],
		also: ['/admin/courses/review', '/admin/training/assigned']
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
			{ href: '/admin/news' },
			{ href: '/admin/emails', label: 'Email words' }
		],
		also: [
			'/admin/content/settings',
			'/admin/content/links',
			'/admin/content/terms',
			'/admin/content/verses',
			'/admin/content/field-cards',
			'/admin/content/staff',
			'/admin/content/social',
			'/admin/content/social/clips',
			'/admin/content/brand',
			'/admin/content/order',
			'/admin/content/jobs',
			'/admin/content/note',
			'/admin/content/minor-words',
			'/admin/content/invites'
		]
	},
	{
		key: 'insights',
		label: 'Insights',
		blurb: 'Reports, rota health and feedback',
		icon: 'chart',
		section: 'manage',
		tabs: [
			{ href: '/admin/report' },
			{ href: '/admin/health' },
			{ href: '/admin/feedback' },
			{ href: '/admin/search' },
			// Logs moved here from Setup (2026-12-02): it is a record of what happened.
			{ href: '/admin/logs' }
		],
		// The stream report is a sixth page, so not a tab: the Report page and the recap link to it.
		// Chat oversight (team chat step 4) is reached from the chat area and from search.
		also: ['/admin/stream', '/admin/chat']
	},
	{
		key: 'setup',
		label: 'Setup',
		blurb: 'Rota setup, switches and gear',
		icon: 'wrench',
		section: 'manage',
		tabs: [
			{ href: '/admin/setup' },
			{ href: '/admin/switches' },
			{ href: '/admin/gear' },
			{ href: '/admin/faults' },
			{ href: '/admin/panic' }
		],
		// Licences is reached from Rota setup and "Needs you", not a sixth tab.
		also: ['/admin/setup/integrations', '/admin/licences']
	}
];

export interface AdminTab {
	href: string;
	label: string;
	cap: Capability;
	/** Not a tab for anyone who has this capability (they have a better way in). */
	hideFrom?: Capability;
}

export interface AdminGroup {
	key: AdminGroupKey;
	label: string;
	blurb?: string;
	icon: GroupIcon;
	section: 'run' | 'manage';
	/** Where the destination opens: its first tab this person may open. */
	href: string;
	/** The tabs this person may open. */
	tabs: AdminTab[];
	/** Pages of this destination that are not tabs (see GroupDef.also). */
	also: string[];
	/** See GroupDef.door. */
	door?: string;
}

const pageByHref = new Map(adminPages.map((p) => [p.href, p]));

/** Every group with all its tabs, whoever is looking (for tests). */
export const adminGroupsAll: AdminGroup[] = GROUPS.map((g) => {
	const tabs = g.tabs.map((t) => {
		const p = pageByHref.get(t.href);
		if (!p) throw new Error(`admin-nav: no page for ${t.href}`);
		return { href: p.href, label: t.label ?? p.label, cap: p.cap, hideFrom: t.hideFrom };
	});
	const also = g.also ?? [];
	for (const href of also)
		if (!pageByHref.has(href)) throw new Error(`admin-nav: no page for ${href}`);
	return {
		key: g.key,
		label: g.label,
		icon: g.icon,
		section: g.section,
		href: tabs[0].href,
		tabs,
		also,
		door: g.door
	};
});

/** The destinations someone with these roles may open, each with only the tabs they may open. */
export function adminGroupsFor(roles: Parameters<typeof can>[0]): AdminGroup[] {
	return (
		adminGroupsAll
			.map((g) => {
				const tabs = g.tabs.filter(
					(t) => can(roles, t.cap) && !(t.hideFrom && can(roles, t.hideFrom))
				);
				// No tab to open: the group's door page, when this person may open it.
				const door =
					!tabs.length && g.door && can(roles, pageByHref.get(g.door)!.cap) ? g.door : null;
				return { ...g, tabs, href: tabs[0]?.href ?? door ?? g.href, door: door ?? undefined };
			})
			.filter((g) => g.tabs.length > 0 || g.door)
			// A destination that is only a door (a team lead's People) goes last, so the workspace
			// still opens on the page the person's role is mostly for (a worship leader's guides).
			.sort((a, b) => Number(!!a.door) - Number(!!b.door))
	);
}

/** The destination a coordinator page belongs to. */
export function adminGroupOf(pathname: string): AdminGroupKey {
	const href = currentAdminPage(pathname).href;
	return (
		adminGroupsAll.find((g) => g.tabs.some((t) => t.href === href) || g.also.includes(href))?.key ??
		'today'
	);
}

/** The pathname is inside the coordinator area. */
export function inAdmin(pathname: string): boolean {
	return pathname === '/admin' || pathname.startsWith('/admin/');
}
