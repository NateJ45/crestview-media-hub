// A page that shows asks or swaps first closes the ones past their time, then reads the list. Almost
// always nothing is due, so waiting for the sweep before reading cost a round trip for nothing
// (docs/PERFORMANCE.md "The last three, 2026-12-20").

/**
 * Runs `read` beside `sweep` and gives its answer, unless the sweep wrote something (it returns
 * true): then `read` runs again, after the write, so nothing it closed is ever shown as open. The
 * sweep's look goes out first, so a sweep another request finished is in both or only in `read`.
 */
export async function besideSweep<T>(
	sweep: () => Promise<boolean>,
	read: () => Promise<T>
): Promise<T> {
	const swept = sweep();
	const first = read();
	first.catch(() => {}); // awaited below, unless the sweep wrote or failed
	return (await swept) ? read() : first;
}
