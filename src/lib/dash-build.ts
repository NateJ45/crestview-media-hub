// The dashboard build-in hook (DESIGN.md "Dashboards build in"). Call `dashBuild()` at the top
// of a dashboard page's script: it decides `in` or `still` before the cards render and clears
// the mark when you leave for another page (not for a query or tab change on the same page).
import { beforeNavigate } from '$app/navigation';
import { page } from '$app/state';
import { startBuild } from './motion.js';

export function dashBuild(): void {
	const path = page.url.pathname;
	const leave = startBuild(path);
	beforeNavigate(({ to, willUnload }) => {
		if (willUnload || to?.url.pathname !== path) leave();
	});
}
