// The `data-tour` key of each place in the top bar and the phone bar. Written out (never
// built from the address) so the "every target exists" spec can find them.
const NAV: readonly { href: string; tour: string }[] = [
	{ href: '/my', tour: 'nav-my' },
	{ href: '/my/schedule', tour: 'nav-services' },
	{ href: '/my/learn', tour: 'nav-learn' },
	{ href: '/my/team/people', tour: 'nav-people' },
	{ href: '/my/chat', tour: 'nav-chat' },
	{ href: '/worship-team', tour: 'nav-worship' }
];

export const navTour = (href: string): string | undefined => NAV.find((n) => n.href === href)?.tour;
