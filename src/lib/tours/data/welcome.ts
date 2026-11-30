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
				narrow: { place: 'top' }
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
		version: 1,
		kind: 'welcome',
		name: 'Welcome tour for coordinators',
		cap: 'rota.read',
		workspace: 'admin',
		routes: ['/admin'],
		steps: [
			{
				target: 'nav-admin-today',
				title: 'Today',
				body: 'Your starting point. It shows how Sunday is looking.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'needs-you',
				title: 'Needs you',
				body: 'Anything waiting on a coordinator gets a row here. Work down the list.',
				place: 'bottom'
			},
			{
				target: 'nav-admin-schedule',
				title: 'Schedule',
				body: 'Every Sunday and who is on. Fill gaps from here.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'nav-admin-people',
				title: 'People',
				body: 'One page for each person, plus enquiries and the Roster.',
				place: 'right',
				narrow: { place: 'top' }
			},
			{
				target: 'workspace-switch',
				title: 'Two sides of the hub',
				body: 'Switch between your own Sundays and the coordinator area here.',
				place: 'right',
				narrow: {
					target: 'nav-more',
					body: 'Open More to switch to My Sundays and back. The rest of the pages are there too.',
					place: 'top'
				}
			},
			{
				target: 'sync-state',
				title: 'Rota check',
				body: 'This says when the hub last read the rota Sheet. Green and recent is good.',
				place: 'bottom'
			},
			{
				target: 'profile-menu',
				title: 'Help and settings',
				body: 'Your menu has settings and "Tours and help". Replay any tour from there.',
				place: 'bottom',
				narrow: {
					target: 'nav-more',
					title: 'Help and tours',
					body: '"Tours and help" is in More as well. Replay any tour from there.',
					place: 'top'
				}
			}
		]
	},
	{
		id: 'welcome-worship',
		version: 1,
		kind: 'welcome',
		name: 'Welcome tour for the worship team',
		cap: 'worship.enter',
		workspace: 'worship',
		routes: ['/worship'],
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
