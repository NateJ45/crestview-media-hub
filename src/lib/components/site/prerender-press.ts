// Opening a prerendered public page (src/lib/speculation.ts). SvelteKit's router answers a link
// press inside the page and so would never use the copy the browser prerendered on hover or
// press. A link to one of the six pages that the person pressed with a pointer, in a browser
// that follows the rules, therefore goes through a whole-page load, which shows the finished copy
// at once (DESIGN.md "Public shell", the cross-page fade keeps it from snapping). Keyboard
// presses, other browsers and signed-in people keep the router, which preloads on hover anyway.
import { speculationTarget } from '#lib/speculation.js';

/** How long after a pointer press the click still counts as that press. */
const PRESS_MS = 3000;

let last: { href: string; at: number } | null = null;

/** Does this browser follow speculation rules? */
export function followsRules(): boolean {
	return (
		typeof HTMLScriptElement !== 'undefined' &&
		typeof HTMLScriptElement.supports === 'function' &&
		HTMLScriptElement.supports('speculationrules')
	);
}

/** Remember the link a pointer pressed (listen on the window, capture phase). */
export function notePress(e: PointerEvent, now = Date.now()): void {
	const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
	last = a ? { href: a.href, at: now } : null;
}

/** Forget the last press (tests). */
export function forgetPress(): void {
	last = null;
}

/** Should this router navigation be a whole-page load instead, to open the prerendered copy? */
export function opensPrerendered(
	to: URL,
	from: URL | null | undefined,
	opts: { signedIn: boolean; follows: boolean; now?: number }
): boolean {
	if (opts.signedIn || !opts.follows || !last) return false;
	const now = opts.now ?? Date.now();
	if (now - last.at > PRESS_MS) return false;
	const pressed = new URL(last.href);
	if (pressed.origin !== to.origin || pressed.pathname !== to.pathname) return false;
	if (!speculationTarget(to, to.origin)) return false;
	// The same page (a section link): the router scrolls, nothing to open.
	if (from && from.pathname === to.pathname) return false;
	return true;
}
