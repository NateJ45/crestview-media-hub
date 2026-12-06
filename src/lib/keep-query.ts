/**
 * A form action that keeps the page's own query. Posting to a bare `?/name` leaves the browser
 * there, so a board on `?account=youth&week=...` (or a look-back on `?month=`) jumped back to
 * the default one after every press.
 */
export function keepQuery(url: { searchParams: Iterable<[string, string]> }, name: string): string {
	const keep = new URLSearchParams([...url.searchParams].filter(([k]) => !k.startsWith('/')));
	const rest = keep.toString();
	return rest ? `?/${name}&${rest}` : `?/${name}`;
}
