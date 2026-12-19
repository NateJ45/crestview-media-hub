// The store behind "recently opened" under Services (`recent-dates.ts` has the rules).
import { openedDate, readDates, RECENT_KEY, withDate } from './recent-dates.js';

class RecentDates {
	list = $state<string[]>([]);

	load() {
		try {
			this.list = readDates(localStorage.getItem(RECENT_KEY));
		} catch {
			// Storage is closed to this page: the list stays empty.
		}
	}

	/** Note the page now open. `keep`: false on a shared computer, where nothing is stored. */
	note(pathname: string, keep: boolean) {
		const date = openedDate(pathname);
		if (!date || this.list[0] === date) return;
		this.list = withDate(this.list, date);
		if (!keep) return;
		try {
			localStorage.setItem(RECENT_KEY, JSON.stringify(this.list));
		} catch {
			// As above.
		}
	}
}

export const recentDates = new RecentDates();
