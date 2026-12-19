// The three welcome tours, one per workspace. They point at the frame (the top bar and
// the right rail, or the phone's bottom bar and header), so they work from any page of their
// workspace. The menu is the same five places everywhere (src/lib/main-nav.ts): My Schedule,
// Services, Academy, People and Chat, with "Tools and settings" in the person menu.
import type { Tour } from '../types.js';

export const welcomeTours: Tour[] = [
	{
		id: 'welcome-team',
		version: 3,
		kind: 'welcome',
		name: 'Welcome tour',
		cap: 'team.enter',
		workspace: 'team',
		routes: ['/my'],
		steps: [
			{
				target: 'nav-my',
				title: 'My Schedule',
				body: 'This is where you start. Dates waiting for your answer come first, then the days you are on.',
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-services',
				title: 'Services',
				body: 'Every service date has one page: who is on, the order, the times and the files.',
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-people',
				title: 'People',
				body: 'Everyone on the teams, with a search and who serves on which job.',
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-chat',
				title: 'Chat',
				body: 'Talk with your team, and read team news. The number is what you have not read.',
				place: 'left',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-learn',
				title: 'The Academy',
				body: 'Short courses and guides for every job. Go at your own pace.',
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'bell',
				title: 'For you',
				body: 'Questions and changes meant for you land here. A number means something is new.',
				place: 'bottom'
			},
			{
				target: 'profile-menu',
				title: 'Your menu',
				body: 'Your details, and "Tools and settings" for gear, shoots, files and the rest.',
				narrow: {
					body: 'Your details, to-dos, help, and "Tools and settings" for gear, shoots, files and the rest.'
				},
				place: 'bottom'
			}
		]
	},
	{
		id: 'welcome-admin',
		version: 4,
		kind: 'welcome',
		name: 'Welcome tour for leaders',
		cap: 'rota.read',
		workspace: 'admin',
		routes: ['/admin'],
		steps: [
			{
				target: 'profile-menu',
				title: 'Your pages as a leader',
				body: '"Tools and settings" has a tab per team. "All leader pages" lists every page, and Hub settings is for the whole hub.',
				place: 'bottom'
			},
			{
				target: 'needs-you',
				title: 'Needs you',
				body: 'Cover gaps, sign-offs, enquiries, swaps, faults and more. The first few are on My Schedule too.',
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
		version: 4,
		kind: 'welcome',
		name: 'Welcome tour for the worship team',
		cap: 'worship.enter',
		workspace: 'worship',
		routes: ['/worship-team'],
		steps: [
			{
				target: 'nav-worship',
				title: 'My Schedule',
				body: 'Who is running sound and slides this Sunday, and anything new.',
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-services',
				title: 'Services',
				body: "Each Sunday's order, the setlists and the rota, one page per date.",
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-learn',
				title: 'The Academy',
				body: 'The Band and booth guides and course live here.',
				place: 'bottom',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-chat',
				title: 'Chat',
				body: 'Talk with the band and the choir, and read worship news.',
				place: 'left',
				narrow: { place: 'top' }
			},
			{
				target: 'profile-menu',
				title: 'Your menu',
				body: 'Your details, your settings and the rest of the tools.',
				place: 'bottom'
			}
		]
	}
];
