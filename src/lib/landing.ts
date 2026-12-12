// Where someone off the rota (base role `guest`) lands: one list, shared by the server's
// `landingFor` (sign-in, the team layout's bounce) and the frame's `hubHome` (the logo, the error
// pages' way back), so "your own page" means the same place everywhere. Pure: capabilities only.
import { can, type AnyRole } from '#lib/capabilities.js';

export function guestLanding(roles: readonly AnyRole[]): string {
	// Church staff and the pastor: the read-only Church overview.
	if (can(roles, 'staff.overview')) return '/admin/staff';
	// The worship team (and the worship leader, who can also open the editors) land here.
	if (can(roles, 'worship.enter')) return '/worship-team';
	// The Creative leader off the rota: the social desk is their place.
	if (can(roles, 'social.manage')) return '/my/social';
	// A youth creator or approver off the rota: the Youth board (the layout sends them to
	// /welcome instead while the youth switch is off).
	if (can(roles, 'social.youth.make')) return '/my/social?account=youth';
	// A Creative member off the rota (no desk of their own yet): the Academy.
	if (can(roles, 'academy.guest')) return '/my/learn';
	// An editor off the rota (flow audit 8, Admin 9): All content lists everything they may change.
	if (can(roles, 'content.list') && can(roles, 'pages.edit')) return '/admin/content';
	if (can(roles, 'admin.enter')) return '/admin';
	if (can(roles, 'guides.read')) return '/wiki';
	// Nothing opens for them (an old youth grant while the switch is off): the welcome page.
	return '/welcome';
}
