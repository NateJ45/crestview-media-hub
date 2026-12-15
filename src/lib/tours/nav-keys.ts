// The `data-tour` key of each place in the sidebar and the phone bar. Written out (never
// built from the address) so the "every target exists" spec can find them.
const NAV: readonly { href: string; tour: string }[] = [
	{ href: '/my', tour: 'nav-my' },
	{ href: '/my/schedule/next', tour: 'nav-this-sunday' },
	{ href: '/my/learn', tour: 'nav-learn' },
	{ href: '/admin', tour: 'nav-admin-today' },
	{ href: '/admin/schedule', tour: 'nav-admin-schedule' },
	{ href: '/admin/people', tour: 'nav-admin-people' },
	{ href: '/worship-team', tour: 'nav-worship' },
	{ href: '/worship-team/order', tour: 'nav-worship-order' },
	{ href: '/worship-team/news', tour: 'nav-worship-news' }
];

export const navTour = (href: string): string | undefined => NAV.find((n) => n.href === href)?.tour;
