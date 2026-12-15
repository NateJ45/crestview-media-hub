// Where the old Sunday addresses go now (docs/SERVICE-PAGE-PLAN.md section 2, "Addresses"). One
// hop for every old address, its query kept: a dated address goes to that date's page, an undated
// one to `/my/schedule/next`, never to a date (a permanent redirect to a date would go stale in
// the browser). Pure, so the table can be tested without a request.
import { isServiceDate } from '#lib/service-page.js';

/** Words an old address used to choose a day or a view; the new address says them in its path. */
const DROPPED = ['date', 'day', 'view'];

/**
 * The new address for an old Sunday page (the This Sunday page, its order and its brief). `tab` is the
 * service page's tab the old page maps to; the rest of the query goes on as it was.
 */
export function sundayForward(search: string, tab?: 'order' | 'files'): string {
	const q = new URLSearchParams(search);
	const asked = q.get('date') ?? '';
	for (const k of DROPPED) q.delete(k);
	if (tab) q.set('tab', tab);
	// A date comes first only when it is a real one; anything else is the current day.
	const path = isServiceDate(asked) ? `/my/schedule/${asked}` : '/my/schedule/next';
	const rest = q.toString();
	return rest ? `${path}?${rest}` : path;
}
