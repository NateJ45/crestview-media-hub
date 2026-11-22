// The coordinator area's pages, in sub-navigation order.
export interface AdminPage {
	href: string;
	label: string;
	title: string;
	lede: string;
	/** Icon beside the label in the sub-navigation. */
	icon: AdminIcon;
}

export type AdminIcon =
	'home' | 'calendar' | 'team' | 'route' | 'list' | 'clock' | 'slides' | 'mail' | 'book' | 'chart';

export const adminPages: AdminPage[] = [
	{
		href: '/admin',
		icon: 'home',
		label: 'Overview',
		title: 'Coordinators',
		lede: 'Where the gaps are in the next eight weeks, who could fill them, and who is using the hub.'
	},
	{
		href: '/admin/schedule',
		icon: 'calendar',
		label: 'Schedule',
		title: 'Schedule',
		lede: 'Pick a name for any job and press Save. It goes straight into the rota Sheet.'
	},
	{
		href: '/admin/roster',
		icon: 'team',
		label: 'Roster',
		title: 'Roster',
		lede: 'Everyone on the Roster tab, with how they like to be reached.'
	},
	{
		href: '/admin/training',
		icon: 'route',
		label: 'Training',
		title: 'Training',
		lede: 'Who can do each job. Changes go to the Training tab.'
	},
	{
		href: '/admin/checklists',
		icon: 'list',
		label: 'Checklists',
		title: 'Checklists',
		lede: 'The steps for each job, as the Checklists tab has them.'
	},
	{
		href: '/admin/setup',
		icon: 'clock',
		label: 'Setup',
		title: 'Setup',
		lede: 'Service times, the next swap date and special services, from the Setup tab.'
	},
	{
		href: '/admin/draft',
		icon: 'slides',
		label: 'Draft rota',
		title: 'Draft rota',
		lede: 'The draft the Sheet has made. Apply it from the Sheet when it looks right.'
	},
	{
		href: '/admin/wiki',
		icon: 'book',
		label: 'Guides',
		title: 'Guides',
		lede: "Write and tidy the team's guides. Every change is kept, so nothing is lost."
	},
	{
		href: '/admin/report',
		icon: 'chart',
		label: 'Report',
		title: 'Report',
		lede: 'How the team is doing over time, in numbers you can print for the church leadership.'
	},
	{
		href: '/admin/emails',
		icon: 'mail',
		label: 'Emails',
		title: 'Emails',
		lede: 'What the new, shorter emails would look like. Nothing is sent from this page.'
	},
	{
		href: '/admin/logs',
		icon: 'mail',
		label: 'Logs',
		title: 'Logs',
		lede: 'The latest problem reports, join requests, swaps and Schedule changes.'
	}
];

export function currentAdminPage(pathname: string): AdminPage {
	const path = pathname.replace(/\/+$/, '') || '/';
	return (
		[...adminPages]
			.sort((a, b) => b.href.length - a.href.length)
			.find((p) => path === p.href || path.startsWith(`${p.href}/`)) ?? adminPages[0]
	);
}
