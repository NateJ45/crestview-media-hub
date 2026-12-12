// The three welcome tours, one per workspace. They point at the frame (sidebar or tab bar and
// the top rail), so they work from any page of their workspace.
import type { Tour } from '../types.js';

export const welcomeTours: Tour[] = [
	{
		id: 'welcome-team',
		version: 1,
		kind: 'welcome',
		name: 'Welcome tour',
		cap: 'team.enter',
		workspace: 'team',
		routes: ['/my'],
		steps: [
			{
				target: 'nav-my',
				title: 'Your Sundays',
				body: 'This is home. Every Sunday you are down for is listed here.',
				place: 'right',
				narrow: { place: 'top' },
				// Not for someone with no Sunday yet (flow audit package 6): it would promise a list.
				needs: 'next-sunday'
			},
			{
				target: 'next-sunday',
				title: 'Your next Sunday',
				body: 'Your next date and job, at a glance. Say "I\'ll be there" on My Sundays so the team knows.',
				place: 'bottom'
			},
			{
				target: 'nav-this-sunday',
				title: 'This Sunday',
				body: "Who is on, the order of service and your checklist. It's the page for the booth.",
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
				body: 'Your menu has settings and "Tours and help". That is also where "Something\'s wrong" lives.',
				place: 'bottom',
				narrow: {
					target: 'nav-more',
					body: 'Gear, settings and "Tours and help" are in here. "Something\'s wrong" is too.',
					place: 'top'
				}
			}
		]
	},
	{
		id: 'welcome-admin',
		version: 2,
		kind: 'welcome',
		name: 'Welcome tour for leaders',
		cap: 'rota.read',
		workspace: 'admin',
		routes: ['/admin'],
		steps: [
			{
				target: 'workspace-switch',
				title: 'The sides of the hub',
				body: 'AV Team is the booth and rota, Creative is shoots and social, Worship is the band. You lead each team from inside it.',
				place: 'right',
				narrow: {
					target: 'nav-more',
					body: 'Switch between AV Team, Creative and Worship in More.',
					place: 'top'
				}
			},
			{
				target: 'admin-run',
				title: 'Lead',
				body: 'Needs you is your start, Plan Sundays is who is on, People is everyone, Training is the Academy.',
				place: 'right',
				narrow: {
					target: 'nav-more',
					body: 'Lead in the bar is your start. Plan Sundays, People and Training are in More.',
					place: 'top'
				}
			},
			{
				target: 'nav-hub-settings',
				title: 'Hub settings',
				body: 'For the whole hub: Content is what people read, Insights is how it goes, Setup is gear and settings.',
				place: 'right',
				narrow: {
					target: 'nav-more',
					title: 'Hub settings is in More',
					body: 'Content and Setup, for the whole hub.',
					place: 'top'
				}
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
				body: 'Rota sync, coverage, confirmations and backup, at a glance.',
				place: 'bottom'
			},
			{
				target: 'bell',
				title: 'The bell',
				body: 'Questions and news meant for you land here too.',
				place: 'bottom'
			},
			{
				target: 'sync-state',
				title: 'The Sheet is the master',
				body: 'The rota lives in the Google Sheet and the hub reads it. Replay this from Tours and help.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'welcome-worship',
		version: 2,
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
				target: 'nav-worship-order',
				title: 'Order of service',
				body: "This Sunday's order, item by item.",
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
				target: 'nav-worship-news',
				title: 'Worship news',
				body: 'Short updates for the band and singers.',
				place: 'right',
				narrow: { target: 'nav-more', body: 'News and settings are in More.', place: 'top' }
			},
			{
				target: 'profile-menu',
				title: 'Help and settings',
				body: 'Your menu has settings and "Tours and help".',
				place: 'bottom',
				narrow: {
					target: 'nav-more',
					title: 'Help and tours',
					body: '"Tours and help" is in More too. Replay this any time.',
					place: 'top'
				}
			}
		]
	}
];
