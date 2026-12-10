// Where the logo in the signed-in frame goes: the home of the workspace you are in, so
// pressing it never drops you on the public site by accident ("Public site" is its own item
// in the account menu and under "More"). Signed out, it is the public home.
import { adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
import { can, type Capability } from '#lib/capabilities.js';
import { inWorship } from '#lib/team.js';

export function hubHome(
	roles: Parameters<typeof can>[0],
	pathname: string,
	/** The frame shows the Worship workspace (a shared page opened from it: lead-nav.ts). */
	worshipFrame = false
): string {
	const may = (c: Capability) => can(roles, c);
	const admin = may('admin.enter') ? (adminGroupsFor(roles)[0]?.href ?? null) : null;
	// Leaders lead from their own workspace (lead-nav.ts): only someone with none stays in /admin.
	if (inAdmin(pathname) && admin && !may('team.enter') && !may('worship.enter')) return admin;
	if (may('worship.enter') && (worshipFrame || inWorship(pathname) || !may('team.enter')))
		return '/worship-team';
	if (may('team.enter')) return '/my';
	return admin ?? '/';
}
