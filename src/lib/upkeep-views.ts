// The parts of /admin/feedback, "Hub upkeep" (`?show=`): feedback, search, speed, chat oversight and
// the logs. Pure, so the page and the load share one list. Each part keeps the title its own page
// had, which a person with only that part still sees (no menu, no new name).
export const UPKEEP_VIEWS = ['feedback', 'search', 'speed', 'chat', 'logs'] as const;
export type UpkeepView = (typeof UPKEEP_VIEWS)[number];

/** The menu's word for each part. */
export const UPKEEP_VIEW_LABELS: Record<UpkeepView, string> = {
	feedback: 'Feedback',
	search: 'Search',
	speed: 'Speed',
	chat: 'Chat oversight',
	logs: 'Logs'
};

/** The old page's title, used alone when a person has one part only. */
export const UPKEEP_OLD_TITLES: Record<UpkeepView, string> = {
	feedback: 'Feedback',
	search: 'Search',
	speed: 'Speed',
	chat: 'Chat oversight',
	logs: 'Logs'
};

export const UPKEEP_TITLE = 'Hub upkeep';

/** The address of a part (feedback is the page's own default, so no `show=`). */
export const upkeepHref = (v: UpkeepView): string =>
	v === 'feedback' ? '/admin/feedback' : `/admin/feedback?show=${v}`;
