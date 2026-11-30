// Page tours of the coordinator area.
import type { Tour } from '../types.js';

export const adminTours: Tour[] = [
	{
		id: 'admin-today',
		version: 1,
		kind: 'page',
		name: 'Today',
		cap: 'rota.read',
		routes: ['/admin'],
		steps: [
			{
				target: 'needs-you',
				title: 'Needs you',
				body: 'Your to-do list. Each row takes you to the right place.',
				place: 'bottom'
			},
			{
				target: 'systems',
				title: 'Is everything working?',
				body: 'A quick check of the rota, emails and the rest.',
				place: 'bottom'
			},
			{
				target: 'next-up',
				title: 'The next Sunday',
				body: 'Who is on and what is still open.',
				place: 'right'
			},
			{
				target: 'team-numbers',
				title: 'How the team is doing',
				body: 'The headline numbers.',
				place: 'top'
			}
		]
	},
	{
		id: 'admin-schedule',
		version: 1,
		kind: 'page',
		name: 'Schedule and draft helper',
		cap: 'rota.read',
		routes: ['/admin/schedule'],
		steps: [
			{
				target: 'schedule-view',
				title: 'Change the view',
				body: 'All Sundays, or just the ones with gaps.',
				place: 'bottom'
			},
			{
				target: 'schedule-board',
				title: 'The Sundays',
				body: 'Every Sunday and who is on each job. Open a Sunday to change it.',
				place: 'top'
			},
			{
				target: 'fill-gap',
				title: 'Fill the next gap',
				body: 'Jumps to the first open job.',
				place: 'bottom'
			},
			{
				target: 'tab-draft',
				title: 'Draft helper',
				body: 'It suggests names for open jobs. Nothing is saved until you accept.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'person',
		version: 1,
		kind: 'page',
		name: 'A person page',
		cap: 'rota.read',
		routes: ['/admin/people/[name]'],
		steps: [
			{
				target: 'person-contact',
				title: 'How to reach them',
				body: 'Email and phone, for coordinators only.',
				place: 'right'
			},
			{
				target: 'person-learning',
				title: 'Learning',
				body: 'Their steps for each job. Sign off the Sunday ones here.',
				place: 'left'
			},
			{
				target: 'person-wishes',
				title: 'What they would like',
				body: 'How often, and what suits them.',
				place: 'right'
			}
		]
	},
	{
		id: 'enquiries',
		version: 1,
		kind: 'page',
		name: 'Enquiries board',
		cap: 'enquiries.read',
		routes: ['/admin/enquiries'],
		steps: [
			{
				target: 'enquiry-board',
				title: 'From hello to joined',
				body: 'People who asked to try a Sunday. Each column is a stage.',
				place: 'top'
			},
			{
				target: 'enquiry-card',
				title: 'Move a card',
				body: 'Drag it, or use its menu. Nobody is emailed when you do.',
				place: 'right'
			},
			{
				target: 'join-link',
				title: 'Invite someone',
				body: 'Share this link so people can sign up.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'training',
		version: 1,
		kind: 'page',
		name: 'Training board',
		cap: 'rota.read',
		routes: ['/admin/training'],
		steps: [
			{
				target: 'training-view',
				title: 'Two views',
				body: 'A grid of everyone, or a board for one job.',
				place: 'bottom'
			},
			{
				target: 'training-main',
				title: 'Who can do what',
				body: 'Changes here go to the Training tab.',
				place: 'top'
			},
			{
				target: 'sign-off',
				title: 'Sign off a Sunday',
				body: 'When someone has done a step on the day, mark it here.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'admin-setup',
		version: 1,
		kind: 'page',
		name: 'Setup',
		cap: 'rota.read',
		routes: ['/admin/setup'],
		steps: [
			{
				target: 'setup-services',
				title: 'Service times',
				body: 'Read from the Setup tab of the Sheet. Change them there.',
				place: 'right'
			},
			{
				target: 'setup-swap',
				title: 'Next swap date',
				body: 'The date the hub uses when the services change over.',
				place: 'left'
			},
			{
				target: 'setup-more',
				title: 'Search and phones',
				body: 'Keep search up to date and manage phone notifications.',
				place: 'top'
			}
		]
	}
];
