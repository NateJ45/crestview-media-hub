// The dashboard build-in hook (DESIGN.md "Dashboards build in"). Call `dashBuild()` at the top
// of a dashboard page's script: it decides `in` or `still` before the cards render and clears
// the mark when the page goes away (not for a query or tab change on the same page, which keeps
// the page). Clearing on destroy, never on `beforeNavigate`: while the next page loads, the old
// one must stay `still`, or its charts would replay their entrance.
import { onDestroy } from 'svelte';
import { page } from '$app/state';
import { startBuild } from './motion.js';

export function dashBuild(): void {
	onDestroy(startBuild(page.url.pathname));
}
