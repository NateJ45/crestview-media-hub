// "Your first week": the card on Hub settings until every step is done or "Not now". Shared by the
// card and the server. Progress is kept with the tours (tour_marks, items "week:<id>"), per person,
// only added to. A leader sees only the steps they can do (`weekItemsFor`).
import { can, type AnyRole } from '#lib/capabilities.js';

export interface WeekItem {
	id: 'tour' | 'profile' | 'needs' | 'post' | 'help' | 'live';
	title: string;
	note: string;
	/** The button: a tour to start, or a page to open. */
	action: string;
	tour?: string;
	href?: string;
	/** Opening it counts as done. The others tick when the hub sees it happen. */
	onOpen?: boolean;
	/** Who can do it; left out for a step that is everybody's. */
	may?: (roles: readonly AnyRole[]) => boolean;
}

/** "Needs you" is a page for whoever leads AV or Creative. */
const hasQueue = (roles: readonly AnyRole[]) =>
	can(roles, 'rota.read', 'av') || can(roles, 'rota.read', 'creative');

export const WEEK_ITEMS: readonly WeekItem[] = [
	{
		id: 'tour',
		title: 'Take the welcome tour',
		note: 'Thirty seconds round the leaders area.',
		action: 'Start the tour',
		tour: 'welcome-admin',
		href: '/admin',
		may: hasQueue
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
		href: '/admin',
		onOpen: true,
		may: hasQueue
	},
	{
		id: 'post',
		title: 'Post some team news',
		note: 'Nothing is emailed when you do.',
		action: 'Open team news',
		href: '/my/news?manage=1',
		may: (roles) => can(roles, 'news.write')
	},
	{
		id: 'help',
		title: 'Fix a help card',
		note: 'The starting cards are drafts. Read them and put one right.',
		action: "Open Something's wrong cards",
		href: '/my/help?view=manage',
		may: (roles) => can(roles, 'panic.edit')
	},
	{
		id: 'live',
		title: 'Try a live run',
		note: 'On a Sunday before the service, call it, step through, then End.',
		action: 'Open the service page',
		href: '/my/schedule/next',
		may: (roles) => can(roles, 'live.call')
	}
];

/** The steps this person can do. One step is no list, so then there is no card. */
export function weekItemsFor(roles: readonly AnyRole[]): readonly WeekItem[] {
	const mine = WEEK_ITEMS.filter((i) => !i.may || i.may(roles));
	return mine.length > 1 ? mine : [];
}

export type WeekId = WeekItem['id'];

/** "week:<id>" for an item, "week:card" for "Not now". */
export const isWeekMark = (item: string) =>
	item === 'week:card' || WEEK_ITEMS.some((i) => `week:${i.id}` === item);
