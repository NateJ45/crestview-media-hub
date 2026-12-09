// Pull to refresh in the installed app (ui/PullRefresh.svelte). Plain rules, tested in
// pull-refresh.spec.ts. DESIGN.md "Pull to refresh".
//
// Only where a phone app would have it: the hub opened from the home screen (standalone), a
// touch screen, a signed-in area (/my, /admin, /worship-team), and no live run on (the booth must
// never reload under someone mid-service). A browser tab keeps its own pull and reload.

/** The signed-in areas. Public pages never get it. */
export const PULL_AREAS = ['/my', '/admin', '/worship-team'] as const;

/** Distance (px, after resistance) that refreshes when the finger lifts. */
export const PULL_THRESHOLD = 64;
/** The furthest the indicator travels. */
export const PULL_MAX = 96;

export function pullAllowed(p: {
	standalone: boolean;
	coarse: boolean;
	path: string;
	live: boolean;
}): boolean {
	if (!p.standalone || !p.coarse || p.live) return false;
	return PULL_AREAS.some((a) => p.path === a || p.path.startsWith(`${a}/`));
}

/** The finger's travel, damped so the indicator lags it and stops at PULL_MAX. */
export function pullDistance(dy: number): number {
	if (dy <= 0) return 0;
	return Math.min(PULL_MAX, dy * 0.5);
}

/** Whether a gesture is a pull: mostly downward, not a sideways swipe. */
export function isPull(dx: number, dy: number): boolean {
	return dy > 0 && dy > Math.abs(dx) * 1.5;
}

/** A touch that starts here is left alone: fields, editors, anything marked, a scrolled box. */
export const PULL_SKIP =
	'input, textarea, select, [contenteditable=""], [contenteditable="true"], [draggable="true"], [data-no-pull], dialog[open], [aria-modal="true"]';
