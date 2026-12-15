// The three welcome tours, one per workspace. They point at the frame (sidebar or tab bar and
// the top rail), so they work from any page of their workspace. The menu is the same five places
// everywhere (calmer hub step 6, src/lib/main-nav.ts): Home, Schedule, Team, Learn and, for a
// leader, Needs you. There is no "More" and no workspace switch to point at.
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
				target: 'nav-this-sunday',
				title: 'Schedule',
				body: 'One page for every service date: who is on, the order of service, the times and the files.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-team',
				title: 'Team',
				body: "Chat, news, gear, requests and your team's people, all in one place.",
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
				target: 'bell',
				title: 'For you',
				body: 'Questions and changes meant for you land here. A number means something is new.',
				place: 'bottom'
			},
			{
				target: 'search',
				title: 'Search',
				body: 'Find a guide, a person or a page. Type what you are after.',
				place: 'bottom'
			},
			{
				target: 'profile-menu',
				title: 'Help and settings',
				body: 'Your menu has settings and "Tours and help". "Something\'s wrong" is on the Team page.',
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
				target: 'nav-team',
				title: 'Team',
				body: 'Each team has a tab. "Leading this team" holds your pages, and "All leader pages" lists every one.',
				place: 'right',
				narrow: { place: 'top' }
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
				body: 'Cover gaps, sign-offs, enquiries, swaps, faults, feedback, search misses and missing guardians.',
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
				target: 'nav-this-sunday',
				title: 'Schedule',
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
				target: 'nav-team',
				title: 'Team',
				body: 'Worship news, chat and the band are here.',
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
