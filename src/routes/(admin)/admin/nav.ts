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
		title: 'Coordinators',
		lede: 'Where the gaps are in the next eight weeks, who could fill them, and who is using the hub.'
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
		href: '/admin/roster',
		cap: 'rota.read',
		icon: 'team',
		label: 'Roster',
		title: 'Roster',
		lede: 'Everyone on the Roster tab, with how they like to be reached.'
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
		href: '/admin/people',
		cap: 'rota.read',
		icon: 'team',
		label: 'People',
		title: 'People',
		lede: 'Everyone on the rota, one page each: jobs, learning, Sundays and how to reach them.'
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
		href: '/admin/checklists',
		cap: 'checklists.edit',
		icon: 'list',
		label: 'Checklists',
		title: 'Checklists',
		lede: 'The steps for each job on a Sunday. Edit them here; volunteers see what you publish.'
	},
	{
		href: '/admin/news',
		cap: 'news.edit',
		icon: 'mail',
		label: 'Team news',
		title: 'Team news',
		lede: 'Short updates for the team instead of an email chain. They show on My Sundays.'
	},
	{
		href: '/admin/setup',
		cap: 'rota.read',
		icon: 'clock',
		label: 'Setup',
		title: 'Setup',
		lede: 'Service times, the next swap date and special services, from the Setup tab.'
	},
	{
		href: '/admin/draft',
		cap: 'rota.read',
		icon: 'slides',
		label: 'Draft rota',
		title: 'Draft rota',
		lede: 'The draft the Sheet has made. Apply it from the Sheet when it looks right.'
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
		cap: 'guides.edit',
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
	{
		href: '/admin/report',
		cap: 'report.read',
		icon: 'chart',
		label: 'Report',
		title: 'Report',
		lede: 'How the team is doing over time, in numbers you can print for the church leadership.'
	},
	{
		href: '/admin/emails',
		cap: 'emails.edit',
		icon: 'mail',
		label: 'Emails',
		title: 'Emails',
		lede: 'The new, shorter emails: change their words and see them with real rota data. Nothing is sent from here.'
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
		lede: 'Who may write guides and pages, and who from the church may read the report.'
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
