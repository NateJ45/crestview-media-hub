// Where the logo in the signed-in frame goes: the home of the workspace you are in, so
// pressing it never drops you on the public site by accident ("Public site" is its own item
// in the account menu and under "More"). Signed out, it is the public home.
import { adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
import { can, isPastorOnly, type AnyRole, type Capability } from '#lib/capabilities.js';
import { guestLanding, hasPlacesHome } from '#lib/landing.js';
import { inWorship } from '#lib/team.js';

export function hubHome(
	roles: readonly AnyRole[] | null | undefined,
	pathname: string,
	/** The frame shows the Worship workspace (a shared page opened from it: lead-nav.ts). */
	worshipFrame = false
): string {
	const may = (c: Capability) => can(roles ?? [], c);
	const admin = may('admin.enter') ? (adminGroupsFor(roles)[0]?.href ?? null) : null;
	// The pastor reads the Worship workspace but it is not theirs: their home is Church overview
	// (flow audit 2026-12-11, Worship 10).
	const pastor = isPastorOnly(roles);
	const worship = may('worship.enter') && !pastor;
	// Leaders lead from their own workspace (lead-nav.ts): only someone with none stays in /admin.
	if (inAdmin(pathname) && admin && !may('team.enter') && !worship)
		return pastor ? guestLanding(roles ?? []) : admin;
	const places = hasPlacesHome(roles ?? []);
	if (worship && (worshipFrame || inWorship(pathname) || (!may('team.enter') && !places)))
		return '/worship-team';
	if (may('team.enter')) return '/my';
	// Off the rota: the same landing page sign-in uses (landing.ts), never the public site.
	return roles?.length ? guestLanding(roles) : '/';
}
