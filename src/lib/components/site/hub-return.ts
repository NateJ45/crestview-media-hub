// "Back to the hub" on the public pages: where it goes. PublicShell remembers the signed-in
// page a person came from (this tab only); without one, it is their workspace home, worked out
// on the server (root +layout.server.ts, hubHome). Pure, so it is tested.

const KEY = 'cv-hub-from';
const HUB = /^\/(my|admin|worship-team|wiki)(\/|\?|$)/;

/** A page of the signed-in hub (never an outside address). */
export const isHubPath = (path: string): boolean => HUB.test(path);

/** Where the link goes, or null for someone with no way into the hub. */
export function backHref(from: string | null, home: string | null | undefined): string | null {
	if (!home || home === '/') return null;
	return from && isHubPath(from) ? from : home;
}

/** Keeps the page just left, if it was in the hub, and returns the one kept. */
export function rememberHub(left: string | null): string | null {
	const hub = left && isHubPath(left) ? left : null;
	try {
		if (hub) sessionStorage.setItem(KEY, hub);
		return hub ?? sessionStorage.getItem(KEY);
	} catch {
		return hub;
	}
}
