// Leader places that are views of a team page (2026-12-19; they were leader pages of their own, and
// each old address forwards: leader-forwards.ts). Search finds them by the words people know them by.
// Each keeps the capability the old page asked, so nobody is shown one they may not open. Pure.
import type { Capability, LeaderTeam } from '#lib/capabilities.js';

export interface MovedScreen {
	href: string;
	label: string;
	lede: string;
	cap: Capability;
	keywords: string;
	/** The team the capability is asked for, when the place is one team's. */
	team?: LeaderTeam;
	/** Only while this hub switch is on (chat oversight is a 404 while chat is off). */
	needs?: 'chat';
}

export const MOVED_SCREENS: readonly MovedScreen[] = [
	{
		href: '/my/schedule?edit=1',
		label: 'Change the schedule',
		lede: 'Every Sunday and who is on each job, to fill and change.',
		cap: 'rota.edit',
		keywords: 'schedule plan sundays rota edit'
	},
	{
		href: '/my/schedule?view=weeks&suggest=1',
		label: 'Suggestions for open jobs',
		lede: 'A name for each open job, and why. Nothing changes until you accept one.',
		cap: 'rota.draft',
		keywords: 'draft rota helper suggest fill gaps'
	},
	{
		href: '/my/schedule?view=weeks',
		label: 'Band schedule',
		lede: 'Who plays and sings on each date, in Many weeks.',
		cap: 'band.manage',
		keywords: 'band desk schedule seats musicians singers'
	},
	{
		href: '/my/schedule/next?tab=files',
		label: 'Files for the next service',
		lede: "The planner's files and what is still needed.",
		cap: 'worship.manage',
		keywords: 'worship documents order of worship sunday prep needed planner'
	},
	{
		href: '/admin/staff#files',
		label: 'Worship files',
		lede: "The planner's files for the coming services, on Church overview.",
		cap: 'staff.overview',
		keywords: 'worship documents order of worship planner'
	},
	{
		href: '/admin/staff#clips',
		label: 'Clips to OK',
		lede: "Sermon clips waiting for the preacher's OK.",
		cap: 'staff.overview',
		keywords: 'sermon clip approve preacher'
	},
	{
		href: '/my/requests?view=board',
		label: 'Requests board',
		lede: 'What people have asked the Media Team for.',
		cap: 'requests.manage',
		keywords: 'media requests board'
	},
	{
		href: '/my/events?tab=manage',
		label: 'Plan events',
		lede: 'Services and events outside Sunday mornings, and the crew each needs.',
		cap: 'events.manage',
		keywords: 'events crew add'
	},
	{
		href: '/my/events?tab=meetings',
		label: 'Meetings',
		lede: 'Team meetings and rehearsals. People see them in For you and say whether they can come.',
		cap: 'meetings.edit',
		keywords: 'meeting rehearsal'
	},
	{
		href: '/my/news?manage=1',
		label: 'Write team news',
		lede: 'Short updates for the team, with drafts and the archive.',
		cap: 'news.write',
		keywords: 'team news announcement'
	},
	{
		href: '/my/series?view=manage',
		label: 'Edit the sermon series',
		lede: 'Each series, its Sundays and its artwork.',
		cap: 'prep.manage',
		keywords: 'sermon series artwork'
	},
	{
		href: '/my/team/people?team=av&view=roster',
		label: 'AV scheduling',
		lede: 'Everybody on AV: their jobs, which services, how often and email.',
		cap: 'rota.read',
		keywords: 'people roster rota everyone av team add someone scheduling',
		team: 'av'
	},
	{
		href: '/my/team/people?team=creative&view=roster',
		label: 'Creative scheduling',
		lede: 'Who is on the Creative schedule, their Photo and Video levels and sign-offs.',
		cap: 'rota.read',
		keywords: 'creative people photo video sign-off',
		team: 'creative'
	},
	{
		href: '/my/team/people?team=worship&view=band',
		label: 'Band people',
		lede: 'Who is on the band, what each person plays or sings, and adding or taking someone off.',
		cap: 'band.people',
		keywords: 'musicians singers instruments'
	},
	{
		href: '/my/team/people?team=worship&view=choir',
		label: 'Choir',
		lede: 'Who is in the choir, so the choir emails reach them.',
		cap: 'choir.manage',
		keywords: 'choir singers'
	},
	{
		href: '/admin/enquiries?view=band',
		label: 'Band and choir sign-ups',
		lede: 'People who would like to play in the band or sing in the choir.',
		cap: 'band.enquiries',
		keywords: 'sign-ups band choir new'
	},
	{
		href: '/admin/enquiries?view=weeks',
		label: 'New people',
		lede: 'Everyone in their first eight weeks, and what would help each of them next.',
		cap: 'newcomers.manage',
		keywords: 'newcomers first eight weeks buddy'
	},
	{
		href: '/admin/people/roles?view=team',
		label: 'Your team',
		lede: 'The people on your team. You can add a member or take one off.',
		cap: 'teams.lead',
		keywords: 'members leaders team'
	},
	{
		href: '/admin/people/roles?view=teams',
		label: 'Teams',
		lede: 'Add a team, rename it, retire it or bring it back.',
		cap: 'teams.manage',
		keywords: 'new team rename retire'
	},
	{
		href: '/admin/people/safeguarding?view=under-18',
		label: 'Under 18s',
		lede: 'Everyone under 18, who has a guardian on file and the consent by use.',
		cap: 'minors.read',
		keywords: 'minors guardian consent youth'
	},
	{
		href: '/admin/people/safeguarding?view=children',
		label: 'Linked children',
		lede: 'Children a guardian asked to link, so they can look at the hub for them.',
		cap: 'guardians.manage',
		keywords: 'guardian parent child'
	},
	{
		href: '/my/learn/team?view=levels',
		label: 'Training',
		lede: 'Who can do each job, and signing someone off for a Sunday.',
		cap: 'rota.read',
		keywords: 'training board levels trained sign-off who has passed courses',
		team: 'av'
	},
	{
		href: '/my/learn/team?view=assigned',
		label: 'Assigned learning',
		lede: 'Give a course, guide, path or link to people, and see who has what.',
		cap: 'learning.assign',
		keywords: 'give learning assign',
		team: 'av'
	},
	{
		href: '/admin/wiki?kind=courses',
		label: 'Courses',
		lede: 'Lessons and a short final exam for each topic.',
		cap: 'training.edit',
		keywords: 'edit courses lessons exam quiz new course'
	},
	{
		href: '/admin/wiki?kind=paths',
		label: 'Job paths',
		lede: 'The steps someone takes to learn each job.',
		cap: 'training.edit',
		keywords: 'learning paths steps edit'
	},
	{
		href: '/admin/wiki?kind=checklists',
		label: 'Checklists',
		lede: 'The steps for each job on a Sunday.',
		cap: 'checklists.edit',
		keywords: 'edit checklist sunday steps'
	},
	{
		href: '/admin/wiki?kind=documents',
		label: 'Documents and manuals',
		lede: "The team's document library: manuals, wiring and procedures.",
		cap: 'library.manage',
		keywords: 'library manual pdf document add'
	},
	{
		href: '/admin/wiki?kind=links',
		label: 'Training links',
		lede: 'The free videos and courses people are pointed to.',
		cap: 'training.edit',
		keywords: 'links videos churchfront brush up'
	},
	{
		href: '/admin/wiki?kind=questions',
		label: 'Questions to check',
		lede: 'Course questions no person has checked yet.',
		cap: 'courses.review',
		keywords: 'review check questions answers'
	},
	{
		href: '/my/gear/faults',
		label: 'Faults',
		lede: 'What the team has reported as broken or playing up.',
		cap: 'faults.manage',
		keywords: 'broken fault report gear'
	},
	{
		href: '/my/gear/map?view=manage',
		label: 'Booth maps and plans',
		lede: 'A wiring map for each room, and changes drawn before they are made.',
		cap: 'gear.manage',
		keywords: 'booth map wiring plan signal'
	},
	// Website and words, and Emails (step 11, part 4).
	{
		href: '/admin/emails?view=history',
		label: 'Send history',
		lede: 'Which emails the hub sent, when and to how many. Never who.',
		cap: 'emails.edit',
		keywords: 'emails sent log history'
	},
	{
		href: '/admin/emails?view=creative',
		label: 'Creative emails',
		lede: 'The Creative week email for one person and the alerts true now, to read before they send.',
		cap: 'shoots.manage',
		team: 'creative',
		keywords: 'creative week email preview alerts'
	},
	{
		href: '/admin/content/brand/logos#files',
		label: 'Brand files',
		lede: 'The logo and template files the brand kit offers.',
		cap: 'brand.edit',
		keywords: 'brand files logos download upload'
	},
	// Reports, Hub upkeep, Rota setup and Switches (step 11, part 5).
	{
		href: '/admin/report?show=health',
		label: 'Rota health',
		lede: 'How many Sundays each person carries, who could step in, and what would bring it down.',
		cap: 'health.read',
		keywords: 'load bench planning goal recruiting decisions team health',
		team: 'av'
	},
	{
		href: '/admin/report?show=health&team=creative',
		label: 'Creative rota health',
		lede: 'Photo and Video Sundays per person and the bench for each job.',
		cap: 'health.read',
		keywords: 'creative photo video load bench team health',
		team: 'creative'
	},
	{
		href: '/admin/report?show=songs',
		label: 'Song log',
		lede: 'Which songs were sung each Sunday, whether they were streamed or recorded, and the file for CCLI reporting.',
		cap: 'songs.manage',
		keywords: 'songs ccli licensing hymns'
	},
	{
		href: '/admin/feedback?show=search',
		label: 'Search upkeep',
		lede: 'What people looked for and did not find, and the words that mean the same thing.',
		cap: 'search.manage',
		keywords: 'search missed words synonyms answers'
	},
	{
		href: '/admin/feedback?show=speed',
		label: 'Speed',
		lede: "How quick the hub feels on the team's own phones and computers. Nobody is named.",
		cap: 'feedback.triage',
		keywords: 'speed slow quick pages'
	},
	{
		href: '/admin/feedback?show=chat',
		label: 'Chat oversight',
		lede: 'Every room with its counts, open reports, and the messages taken down or hidden.',
		cap: 'chat.oversee',
		keywords: 'chat reports rooms moderate',
		needs: 'chat'
	},
	{
		href: '/admin/feedback?show=logs',
		label: 'Logs',
		lede: 'The latest problem reports, join requests, swaps and schedule changes.',
		cap: 'rota.read',
		keywords: 'log history swaps changes audit',
		team: 'av'
	},
	{
		href: '/admin/setup?show=jobs',
		label: 'Jobs',
		lede: "Each team's jobs: names, order and arrival times.",
		cap: 'services.read',
		keywords: 'jobs arrival times order rename'
	},
	{
		href: '/admin/switches?show=links',
		label: 'Links and checks',
		lede: 'The links people are sent to, the chat and team switches, and what still says "Being checked".',
		cap: 'settings.edit',
		keywords: 'links watch player being checked chat switch'
	},
	{
		href: '/admin/switches?show=booth',
		label: 'Booth links',
		lede: 'OBS, ProPresenter and the sound desk, read through the bridge on the booth PC.',
		cap: 'integrations.manage',
		keywords: 'booth obs propresenter bridge integrations'
	}
];
