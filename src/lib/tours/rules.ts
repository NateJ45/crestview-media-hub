// Which tours a page has, and the one that may start by itself. Pure: no DOM, no bindings
// (rules.spec.ts). Nothing else is ever offered unasked: DESIGN.md "Tours and tips".
import { can, type AnyRole } from '#lib/capabilities.js';
import { tourKey, tours } from './registry.js';
import type { Outcome, Seen, Tour, TourState, Workspace } from './types.js';

/** None of these ever starts a tour or shows its button. The checklist is on the list
 *  because it is the page in use while a service is on. */
const NEVER = [/^\/go(\/|$)/, /^\/sign-in(\/|$)/, /^\/sign-out(\/|$)/, /^\/my\/checklist(\/|$)/];

export function trimPath(path: string): string {
	return path.replace(/\/+$/, '') || '/';
}

const FIXED: Record<string, string[]> = {
	'/my/schedule/[date]': ['/my/schedule/month', '/my/schedule/next'],
	'/admin/people/[name]': ['/admin/people/roles', '/admin/people/safeguarding'],
	'/admin/wiki/[id]': ['/admin/wiki/library'],
	'/admin/emails/[kind]': ['/admin/emails/history'] // forwards now; still not a kind
};

export function matchRoute(pattern: string, path: string): boolean {
	const re = new RegExp(`^${pattern.replace(/\[[^\]]+\]/g, '[^/]+')}$`);
	// A fixed page beside a [param] one is not a value of it.
	if (FIXED[pattern]?.includes(trimPath(path))) return false;
	return re.test(trimPath(path));
}

export const onRoute = (t: { routes?: string[] }, path: string) =>
	!t.routes?.length || t.routes.some((r) => matchRoute(r, path));

const isFor = (t: Tour, roles: readonly AnyRole[] | undefined) =>
	(t.teams ?? [undefined]).some((team) => can(roles, t.cap, team));

/** The page tours of this address that this person may see. */
export function toursFor(path: string, roles: readonly AnyRole[] | undefined): Tour[] {
	if (NEVER.some((r) => r.test(path))) return [];
	return (
		tours
			.filter((t) => t.kind === 'page' && isFor(t, roles) && onRoute(t, path))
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

/**
 * The one thing that may start by itself: a brand-new person's welcome tour, on their workspace
 * home, once. `fresh` is the server's word that the account is new and has no tour recorded
 * (server/tours.ts); any mark since, on this screen included, ends it.
 */
export function autoWelcome(
	path: string,
	workspace: Workspace,
	roles: readonly AnyRole[] | undefined,
	state: TourState
): Tour | null {
	if (state.off || state.live || !state.fresh || Object.keys(state.seen).length) return null;
	const w = welcomeFor(workspace, roles);
	return w && trimPath(path) === w.routes[0] ? w : null;
}

/** The steps as this width shows them. */
export function stepsFor(tour: Tour, narrow: boolean) {
	return tour.steps.map((s) => {
		const { narrow: n, ...base } = s;
		return narrow && n ? { ...base, ...n } : base;
	});
}
