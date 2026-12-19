// The three welcome tours, one per workspace. They point at the frame (sidebar or tab bar and
// the top rail), so they work from any page of their workspace. The menu is the same four places
// everywhere (src/lib/main-nav.ts): Home, Services, Academy and Chat, with "Tools and settings" at
// the sidebar's foot and in the phone's header.
import type { Tour } from '../types.js';

export const welcomeTours: Tour[] = [
	{
		id: 'welcome-team',
		version: 2,
		kind: 'welcome',
		name: 'Welcome tour',
		cap: 'team.enter',
		workspace: 'team',
		routes: ['/my'],
		steps: [
			{
				target: 'nav-my',
				title: 'Home',
				body: 'This is home. Dates waiting for your answer come first, then the days you are on.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-services',
				title: 'Services',
				body: 'Every service date has one page: who is on, the order, the times and the files. People is here too.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-chat',
				title: 'Chat',
				body: 'Talk with your team, and read team news. The number is what you have not read.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-learn',
				title: 'The Academy',
				body: 'Short courses and guides for every job. Go at your own pace.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-tools',
				title: 'Tools and settings',
				body: 'Gear, shoots, files, requests and "Something\'s wrong" are here, with your own settings.',
				place: 'right',
				narrow: { place: 'bottom' }
			},
			{
				target: 'bell',
				title: 'For you',
				body: 'Questions and changes meant for you land here. A number means something is new.',
				place: 'bottom'
			},
			{
				target: 'profile-menu',
				title: 'Help and settings',
				body: 'Your menu has your details, settings and "Tours and help".',
				place: 'bottom'
			}
		]
	},
	{
		id: 'welcome-admin',
		version: 3,
		kind: 'welcome',
		name: 'Welcome tour for leaders',
		cap: 'rota.read',
		workspace: 'admin',
		routes: ['/admin'],
		steps: [
			{
				target: 'nav-tools',
				title: 'Tools and settings',
				body: 'Each team has a tab. "Leading this team" holds your pages, and "All leader pages" lists every one.',
				place: 'right',
				narrow: { place: 'bottom' }
			},
			{
				target: 'profile-menu',
				title: 'Hub settings',
				body: 'Content, Insights and Setup for the whole hub. It is in your menu, top right.',
				place: 'bottom'
			},
			{
				target: 'needs-you',
				title: 'Needs you',
				body: 'Cover gaps, sign-offs, enquiries, swaps, faults and more. The first few are on Home too.',
				place: 'bottom'
			},
			{
				target: 'systems',
				title: 'Is it all working?',
				body: 'The rota, coverage, confirmations and backup, at a glance.',
				place: 'bottom'
			},
			{
				target: 'bell',
				title: 'The bell',
				body: 'Questions and news meant for you land here too.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'welcome-worship',
		version: 3,
		kind: 'welcome',
		name: 'Welcome tour for the worship team',
		cap: 'worship.enter',
		workspace: 'worship',
		routes: ['/worship-team'],
		steps: [
			{
				target: 'nav-worship',
				title: 'Your overview',
				body: 'Who is running sound and slides this Sunday, and anything new.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-services',
				title: 'Services',
				body: "Each Sunday's order, the setlists and the rota, one page per date.",
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-learn',
				title: 'The Academy',
				body: 'The Band and booth guides and course live here.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-chat',
				title: 'Chat',
				body: 'Talk with the band and the choir, and read worship news.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'profile-menu',
				title: 'Help and settings',
				body: 'Your menu has settings and "Tours and help". Replay this any time.',
				place: 'bottom'
			}
		]
	}
];
