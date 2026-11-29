// Where the logo in the signed-in frame goes: the home of the workspace you are in, so
// pressing it never drops you on the public site by accident ("Public site" is its own item
// in the account menu and under "More"). Signed out, it is the public home.
import { adminGroupsFor, inAdmin } from '#lib/admin-nav.js';
import { can, type Capability } from '#lib/capabilities.js';
import { inWorship } from '#lib/team.js';

export function hubHome(roles: Parameters<typeof can>[0], pathname: string): string {
	const may = (c: Capability) => can(roles, c);
	const admin = may('admin.enter') ? (adminGroupsFor(roles)[0]?.href ?? null) : null;
	if (inAdmin(pathname) && admin) return admin;
	if (may('worship.enter') && (inWorship(pathname) || !may('team.enter'))) return '/worship';
	if (may('team.enter')) return '/my';
	return admin ?? '/';
}
