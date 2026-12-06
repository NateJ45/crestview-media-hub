// A page's own view (?tab=, ?view=) read on the client, so switching it never goes to the server.
// The page's load must NOT read that param: SvelteKit re-runs a server load only for the search
// params it read, so a load that leaves `tab` alone answers a click on a tab with no request at
// all and the page re-slices the data it already holds. Links stay plain `?tab=` links (shareable,
// keyboard and no-JS safe); the server render reads the same URL through `page.url`, so the first
// paint is already the right view. docs/PERFORMANCE.md "Team pages, 2026-12-05".

/** The view named by `?<key>=`, if it is one of `allowed`; otherwise `fallback`. */
export function viewParam<T extends string>(
	url: { searchParams: { get(name: string): string | null } },
	key: string,
	allowed: readonly T[],
	fallback: T
): T {
	const asked = url.searchParams.get(key);
	return asked !== null && (allowed as readonly string[]).includes(asked) ? (asked as T) : fallback;
}
