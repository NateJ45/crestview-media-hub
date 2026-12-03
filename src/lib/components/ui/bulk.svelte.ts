// The shared "selection is active" flag (docs/DESIGN.md "Bulk selection").
// `BulkBar` raises it while it shows; `ActionBar` hides itself while it is up, so a page
// never has two bars over the tab bar. A grid that selects (a picture grid) reuses
// `BulkBar` and so gets this for free: nothing else should write `active`.
import { untrack } from 'svelte';

export const bulk = $state({ active: false, count: 0 });

/** Called by `BulkBar` only: how many things are selected right now (0 lowers the flag). */
export function setBulk(count: number) {
	const n = Math.max(0, count);
	// Called from an effect: it must not come to depend on the flag it writes.
	untrack(() => {
		if (bulk.count !== n) bulk.count = n;
		if (bulk.active !== n > 0) bulk.active = n > 0;
	});
}
