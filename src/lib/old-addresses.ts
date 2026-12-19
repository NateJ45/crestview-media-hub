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
	const q = withoutActions(search);
	const asked = q.get('date') ?? '';
	for (const k of DROPPED) q.delete(k);
	if (tab) q.set('tab', tab);
	// A date comes first only when it is a real one; anything else is the current day.
	const path = isServiceDate(asked) ? `/my/schedule/${asked}` : '/my/schedule/next';
	const rest = q.toString();
	return rest ? `${path}?${rest}` : path;
}

/** Query words that name a form action (`?/slot`): a GET never wants them. */
const withoutActions = (search: string): URLSearchParams => {
	const q = new URLSearchParams(search);
	for (const k of [...q.keys()]) if (k.startsWith('/')) q.delete(k);
	return q;
};

const withQuery = (path: string, q: URLSearchParams): string => {
	const rest = q.toString();
	return rest ? `${path}?${rest}` : path;
};

/** The old full rota (`/my/rota`) and its month: Many weeks, the same query (`when`, `who`, `view`, `edit`). */
export const rotaForward = (search: string): string =>
	withQuery('/my/schedule', withoutActions(search));
export const rotaMonthForward = (search: string): string =>
	withQuery('/my/schedule/month', withoutActions(search));

/** The old band rota: Many weeks, where the band is one of the teams. */
export const bandRotaForward = (): string => '/my/schedule?view=weeks';

/** The old band crew page: the current service day (People shows the booth). */
export const bandCrewForward = (): string => '/my/schedule/next';

/**
 * The old Team page (`/my/team`, until 2026-12-18): Tools and settings on the same team's tab, or,
 * for a link to one person (`who`), that person in People.
 */
export function teamForward(search: string): string {
	const q = withoutActions(search);
	const who = q.get('who');
	if (who !== null) return `/my/team/people?who=${encodeURIComponent(who)}`;
	return withQuery('/my/tools', q);
}

/**
 * The old away page (`/my/availability`, until 2026-12-19): the month on My Schedule. Its "How often"
 * view goes to the check-in, which asks the same questions.
 */
export function awayForward(search: string): string {
	return new URLSearchParams(search).get('view') === 'often' ? '/my/check-in' : '/my#away';
}
