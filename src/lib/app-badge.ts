// The number on the installed app's icon: the same count as the bell ("For you": needs an
// answer plus unread, `rail.forYou` from FOR_YOU_SOURCES and KIND_META). Set by AppBadge.svelte
// in the root layout, which also clears it on any page with nobody signed in (so a sign-out,
// or a session that ran out, takes it off). Not from the service worker: calling the badge there
// during a navigation crashed Chromium (2026-12-03). Browsers without
// the Badging API, or a hub that is not installed, simply show nothing. docs/REFERENCE.md "Install and push".

/** What the page data says the icon should show: a number, "clear", or "leave it alone". */
export function badgeFor(data: {
	rail?: { forYou?: number } | null;
	hubHome?: string | null;
}): number | 'clear' | null {
	if (data.rail) return Math.max(0, Math.floor(data.rail.forYou ?? 0));
	// No one signed in (the root layout's hubHome is null only then): nothing to count.
	if (data.hubHome === null) return 'clear';
	// Signed in, on a page without the rail (a public page): keep what the hub last set.
	return null;
}

export interface BadgeNavigator {
	setAppBadge?: (n?: number) => Promise<void>;
	clearAppBadge?: () => Promise<void>;
}

/** Shows `want` on the icon. Never throws; does nothing where badges are not supported. */
export async function applyBadge(nav: BadgeNavigator, want: number | 'clear'): Promise<void> {
	try {
		if (want === 'clear' || want === 0) await nav.clearAppBadge?.();
		else await nav.setAppBadge?.(want);
	} catch {
		// Not allowed here (not installed, a permission, a private window): no badge.
	}
}
