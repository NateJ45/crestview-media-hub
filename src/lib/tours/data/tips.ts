// One-off tips: a small pointer for something easy to miss. Each shows once per person.
import type { Tip } from '../types.js';

export const tips: Tip[] = [
	{
		id: 'search-keys',
		version: 1,
		cap: 'notices.read',
		target: 'search',
		title: 'Quick search',
		body: 'Press Ctrl K from any page to search.',
		place: 'bottom',
		width: 'wide'
	},
	{
		id: 'chip-swipe',
		version: 1,
		cap: 'notices.read',
		target: 'chip-row',
		title: 'More this way',
		body: 'Slide this row sideways to see the rest.',
		place: 'bottom',
		width: 'narrow',
		overflowing: true
	},
	{
		id: 'inspector-titles',
		version: 1,
		cap: 'worship.read',
		target: 'order-inspector',
		title: 'Long titles',
		body: 'The tile may cut a long title short. The whole thing is here.',
		place: 'left',
		routes: ['/my/this-sunday/order', '/worship/order'],
		width: 'wide'
	},
	{
		id: 'level-ring',
		version: 1,
		cap: 'team.enter',
		target: 'level-ring',
		title: 'Your level ring',
		body: 'The ring shows how close your next level is. Open the menu to see.',
		place: 'bottom',
		width: 'wide'
	}
];
