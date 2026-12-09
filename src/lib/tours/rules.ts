// Who may be offered what, and when. Pure: no DOM, no bindings (rules.spec.ts). The never-nag
// rules live here and in TourHost; DESIGN.md "Tours and tips" lists them.
import { can, type AnyRole } from '#lib/capabilities.js';
import { tipKey, tips, tourKey, tours } from './registry.js';
import type { Outcome, Seen, Tip, Tour, TourState, Workspace } from './types.js';

/** None of these ever shows a prompt, a tip or a tour button. The checklist is on the list
 *  because it is the page in use while a service is on. */
const NEVER = [/^\/go(\/|$)/, /^\/sign-in(\/|$)/, /^\/sign-out(\/|$)/, /^\/my\/checklist(\/|$)/];

/** A few seconds between one prompt and the next. */
export const PROMPT_GAP_MS = 5000;

export function trimPath(path: string): string {
	return path.replace(/\/+$/, '') || '/';
}

const FIXED: Record<string, string[]> = {
	'/admin/people/[name]': ['/admin/people/roles', '/admin/people/under-18'],
	'/admin/wiki/[id]': ['/admin/wiki/library'],
	'/admin/emails/[kind]': ['/admin/emails/history']
};

export function matchRoute(pattern: string, path: string): boolean {
	const re = new RegExp(`^${pattern.replace(/\[[^\]]+\]/g, '[^/]+')}$`);
	// A fixed page beside a [param] one is not a value of it.
	if (FIXED[pattern]?.includes(trimPath(path))) return false;
	return re.test(trimPath(path));
}

export const onRoute = (t: { routes?: string[] }, path: string) =>
	!t.routes?.length || t.routes.some((r) => matchRoute(r, path));

/** The page tours of this address that this person may see, in offer order. */
export function toursFor(path: string, roles: readonly AnyRole[] | undefined): Tour[] {
	if (NEVER.some((r) => r.test(path))) return [];
	return (
		tours
			.filter((t) => t.kind === 'page' && can(roles, t.cap) && onRoute(t, path))
			// The one that waits for something on screen goes first: it is only there on the day.
			.sort((a, b) => Number(!!b.needs) - Number(!!a.needs))
	);
}

export function welcomeFor(
	workspace: Workspace,
	roles: readonly AnyRole[] | undefined
): Tour | null {
	return (
		tours.find((t) => t.kind === 'welcome' && t.workspace === workspace && can(roles, t.cap)) ??
		null
	);
}

export type SeenMap = Record<string, Seen>;

export function mergeSeen(server: SeenMap, local: SeenMap): SeenMap {
	const out: SeenMap = { ...server };
	for (const [k, v] of Object.entries(local)) {
		const s = out[k];
		if (!s || v.version > s.version) out[k] = v;
		else if (v.version === s.version) {
			out[k] = { version: s.version, outcomes: [...new Set([...s.outcomes, ...v.outcomes])] };
		}
	}
	return out;
}

export function withMark(seen: SeenMap, key: string, version: number, outcome: Outcome): SeenMap {
	return mergeSeen(seen, { [key]: { version, outcomes: [outcome] } });
}

/** 'new': never met. 'changed': met an older version. null: nothing to offer. */
export function offerKind(seen: SeenMap, key: string, version: number): 'new' | 'changed' | null {
	const s = seen[key];
	if (!s) return 'new';
	return s.version < version ? 'changed' : null;
}

/** The welcome tour auto-starts only on its workspace's home, once ever. */
export function autoWelcome(
	path: string,
	workspace: Workspace,
	roles: readonly AnyRole[] | undefined,
	state: TourState
): Tour | null {
	if (state.off || state.live) return null;
	const w = welcomeFor(workspace, roles);
	if (!w || trimPath(path) !== w.routes[0]) return null;
	return state.seen[tourKey(w.id)] ? null : w;
}

export interface Offer {
	tour: Tour;
	changed: boolean;
}

/**
 * The one "New here?" card of this page view, if any. `present` says whether a key is on screen
 * (for tours that wait for one); before the page is drawn it answers false.
 *
 * The invitation is for an area's HOME page only (/my, /admin, /worship-team), and only while the
 * person has never met that tour: once dismissed or taken it never returns on its own (no
 * "What's new" card either). Every other page offers its tour only through the "?" help button.
 */
export function offerFor(
	path: string,
	workspace: Workspace,
	roles: readonly AnyRole[] | undefined,
	state: TourState,
	present: (key: string) => boolean = () => false
): Offer | null {
	if (state.off || state.live) return null;
	// The welcome tour has this view to itself.
	if (autoWelcome(path, workspace, roles, state)) return null;
	const welcome = welcomeFor(workspace, roles);
	const candidates = toursFor(path, roles);
	if (!welcome || trimPath(path) !== welcome.routes[0]) return null;
	for (const tour of candidates) {
		if (tour.needs && !present(tour.needs)) continue;
		// Only a tour never met: a newer version of a tour already answered stays quiet.
		if (offerKind(state.seen, tourKey(tour.id), tour.version) === 'new') {
			return { tour, changed: false };
		}
	}
	return null;
}

/** The tips that could show here, in order. The host still checks the screen. */
export function tipsFor(
	path: string,
	roles: readonly AnyRole[] | undefined,
	state: TourState,
	wide: boolean
): Tip[] {
	if (state.off || state.live || NEVER.some((r) => r.test(path))) return [];
	return tips.filter(
		(t) =>
			can(roles, t.cap) &&
			onRoute(t, path) &&
			(!t.width || (t.width === 'wide') === wide) &&
			offerKind(state.seen, tipKey(t.id), t.version) !== null
	);
}

/** A prompt may show: nothing else this view, and not right after another. */
export function promptAllowed(
	now: number,
	path: string,
	last: { path: string; at: number }
): boolean {
	if (!last.at) return true;
	return last.path !== path && now - last.at >= PROMPT_GAP_MS;
}

/** A tip may start: one prompt a view, not while a tour offer shows. */
export function tipAllowed(
	now: number,
	path: string,
	last: { path: string; at: number },
	offerShowing: boolean
): boolean {
	return !offerShowing && last.path !== path && promptAllowed(now, path, last);
}

/** The steps as this width shows them. */
export function stepsFor(tour: Tour, narrow: boolean) {
	return tour.steps.map((s) => {
		const { narrow: n, ...base } = s;
		return narrow && n ? { ...base, ...n } : base;
	});
}
