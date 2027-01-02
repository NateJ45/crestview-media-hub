// "Your first week as a coordinator": the card on Today until every item is done or "Not now".
// Shared by the card and the server. Progress is kept with the tours (tour_marks, items
// "week:<id>"), per person, only added to.
import { can, type AnyRole, type Capability } from './capabilities.js';

export interface WeekItem {
	id: 'tour' | 'profile' | 'needs' | 'post' | 'help' | 'live';
	title: string;
	note: string;
	/** The button: a tour to start, or a page to open. */
	action: string;
	tour?: string;
	href?: string;
	/** Only for somebody who may do it: a step is never shown to a leader it would turn away. */
	cap?: Capability;
	/** Opening it counts as done. The others tick when the hub sees it happen. */
	onOpen?: boolean;
}

export const WEEK_ITEMS: readonly WeekItem[] = [
	{
		id: 'tour',
		title: 'Take the welcome tour',
		note: 'Thirty seconds round the leaders area.',
		action: 'Start the tour',
		tour: 'welcome-admin'
	},
	{
		id: 'profile',
		title: 'Check your profile',
		note: 'And which of your contacts the team can see.',
		action: 'My profile',
		href: '/my/details#profile',
		onOpen: true
	},
	{
		id: 'needs',
		title: 'Look at "Needs you"',
		note: 'See what is waiting and how a row gets done.',
		action: 'Show me',
		tour: 'admin-today',
		onOpen: true
	},
	{
		id: 'post',
		title: 'Post a meeting or news',
		note: 'Nothing is emailed when you do.',
		action: 'Open team news',
		cap: 'news.write',
		href: '/my/news?manage=1'
	},
	{
		id: 'help',
		title: 'Fix a help card',
		note: 'The starting cards are drafts. Read them and put one right.',
		action: 'Open the help cards',
		cap: 'panic.edit',
		href: '/my/help?view=manage'
	},
	{
		id: 'live',
		title: 'Try a live run',
		note: 'On a Sunday before the service, call it, step through, then End.',
		action: 'Open the service page',
		cap: 'live.call',
		href: '/my/schedule/next'
	}
];

/** The steps this leader can do, in order. */
export const weekItems = (roles: readonly AnyRole[] | null | undefined): WeekItem[] =>
	WEEK_ITEMS.filter((i) => !i.cap || can(roles, i.cap));

export type WeekId = WeekItem['id'];

/** "week:<id>" for an item, "week:card" for "Not now". */
export const isWeekMark = (item: string) =>
	item === 'week:card' || WEEK_ITEMS.some((i) => `week:${i.id}` === item);
