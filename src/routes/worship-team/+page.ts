// "Needs you" is a worship leader's alone, so its code comes with their page and with nobody else's
// (docs/PERFORMANCE.md "Budgets"). Asked for here and not in the page, so the list is in the first
// paint, styles and all.
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data }) => ({
	...data,
	NeedsYou: data.needs ? (await import('#lib/components/admin/NeedsYou.svelte')).default : null
});
