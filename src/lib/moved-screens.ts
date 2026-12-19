// Leader places that are views of a team page (2026-12-19; they were leader pages of their own, and
// each old address forwards: leader-forwards.ts). Search finds them by the words people know them by.
// Each keeps the capability the old page asked, so nobody is shown one they may not open. Pure.
import type { Capability } from '#lib/capabilities.js';

export interface MovedScreen {
	href: string;
	label: string;
	lede: string;
	cap: Capability;
	keywords: string;
}

export const MOVED_SCREENS: readonly MovedScreen[] = [
	{
		href: '/my/schedule?edit=1',
		label: 'Change the rota',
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
		label: 'Band rota',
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
		lede: 'Services and events off the Sunday rota, and the crew each needs.',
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
	}
];
