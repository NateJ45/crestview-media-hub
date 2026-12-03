// The social Week board's "By day" view and the "Add an idea" Day default. Pure: the same posts
// as the stage board, grouped Monday to Sunday with "Any day" last; counts and words only.

export interface DayPost {
	day: string | null;
}

export interface DayGroup<T extends DayPost> {
	/** yyyy-MM-dd, or '' for posts with no day. */
	day: string;
	posts: T[];
}

/** One group per day of the week (empty days kept), then "Any day" when any post has none. */
export function groupByDay<T extends DayPost>(days: string[], posts: T[]): DayGroup<T>[] {
	const groups = days.map((day) => ({ day, posts: posts.filter((p) => p.day === day) }));
	const loose = posts.filter((p) => !p.day || !days.includes(p.day));
	return loose.length ? [...groups, { day: '', posts: loose }] : groups;
}

/**
 * The day "Add an idea" starts on: the first day with nothing planned, not before today when the
 * week is the current one. '' (Any day) when every day already has a post.
 */
export function nextEmptyDay(days: string[], posts: DayPost[], today: string): string {
	const used = new Set(posts.map((p) => p.day).filter(Boolean));
	return days.find((d) => d >= today && !used.has(d)) ?? days.find((d) => !used.has(d)) ?? '';
}

/** "Wednesday" for a yyyy-MM-dd date. */
export function weekdayName(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
		weekday: 'long',
		timeZone: 'UTC'
	});
}

/** The Day field's reason: "Wednesday has nothing yet", or '' when no day is suggested. */
export function emptyDayHint(day: string): string {
	return day ? `${weekdayName(day)} has nothing yet.` : '';
}
