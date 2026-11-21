// The coordinator area's pages, in sub-navigation order.
export interface AdminPage {
	href: string;
	label: string;
	title: string;
	lede: string;
}

export const adminPages: AdminPage[] = [
	{
		href: '/admin',
		label: 'Overview',
		title: 'Coordinators',
		lede: 'Open slots for the next eight weeks, and who has been using the hub.'
	},
	{
		href: '/admin/schedule',
		label: 'Schedule',
		title: 'Schedule',
		lede: 'Pick a name for any job. It goes straight into the rota Sheet.'
	},
	{
		href: '/admin/roster',
		label: 'Roster',
		title: 'Roster',
		lede: 'Everyone on the Roster tab, with how they like to be reached.'
	},
	{
		href: '/admin/training',
		label: 'Training',
		title: 'Training',
		lede: 'Who can do each job. Changes go to the Training tab.'
	},
	{
		href: '/admin/checklists',
		label: 'Checklists',
		title: 'Checklists',
		lede: 'The steps for each job, as the Checklists tab has them.'
	},
	{
		href: '/admin/setup',
		label: 'Setup',
		title: 'Setup',
		lede: 'Service times, the next swap date and special services, from the Setup tab.'
	},
	{
		href: '/admin/draft',
		label: 'Draft rota',
		title: 'Draft rota',
		lede: 'The draft the Sheet has made. Apply it from the Sheet when it looks right.'
	},
	{
		href: '/admin/logs',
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
