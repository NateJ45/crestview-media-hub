// Dated rows grouped under day headings, with a "Today" marker (For you's Coming up, the
// shoot board). Pure. Items keep the order they come in; a day starts at its first item.
import { shortDay } from './search/dates.js';

export interface DayGroup<T> {
	date: string;
	/** "Today", "Tomorrow" or "Sun, Nov 30": the heading words. */
	label: string;
	/** The date line shown beside "Today" and "Tomorrow" (empty for other days). */
	sub: string;
	today: boolean;
	items: T[];
}

const addDay = (iso: string, n: number) =>
	new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

export function groupByDay<T extends { date: string }>(items: T[], today: string): DayGroup<T>[] {
	const out: DayGroup<T>[] = [];
	for (const item of items) {
		let g = out.find((x) => x.date === item.date);
		if (!g) {
			const isToday = item.date === today;
			const near = isToday ? 'Today' : item.date === addDay(today, 1) ? 'Tomorrow' : '';
			g = {
				date: item.date,
				label: near || shortDay(item.date),
				sub: near ? shortDay(item.date) : '',
				today: isToday,
				items: []
			};
			out.push(g);
		}
		g.items.push(item);
	}
	return out;
}
