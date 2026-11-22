// The server guard every (team) and (admin) layout runs. Throws SvelteKit's redirect or error.
import { error, redirect } from '@sveltejs/kit';
import { guard, type Role } from './access.js';

export function requireRole(locals: App.Locals, needed: Role, url: URL) {
	const g = guard({ role: locals.role }, needed, url);
	if (!g.ok) {
		if (g.status === 303) redirect(303, g.location);
		error(403, 'This part is for coordinators.');
	}
	return { user: locals.user!, rota: locals.rota!, role: locals.role!, shared: locals.shared };
}
