// The order's editor comes with the page for the people who may change the order: it is the first
// thing they see, already filled in. Nobody else's page carries it (docs/PERFORMANCE.md "Checks that
// keep it this way"). What everybody shares, and every read, is in `+page.server.ts`.
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ data }) => ({
	...data,
	/** null when it did not come: the order says so, with "Try again". */
	orderLead: data.order?.history
		? await import('#lib/components/service/order/order-lead.js').catch(() => null)
		: null
});
