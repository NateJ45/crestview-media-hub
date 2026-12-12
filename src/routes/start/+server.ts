// The door after signing in when no page was asked for (flow audit package 5): a leader lands on
// their team's Needs you, everyone else on their home (`startFor`, docs/REFERENCE.md "Home base").
// Signed out, it goes to sign-in and comes back here.
import { redirect } from '@sveltejs/kit';
import { startFor } from '#lib/server/access.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ locals }) => {
	if (!locals.user || !locals.role) redirect(303, '/sign-in?next=%2Fstart');
	redirect(303, startFor({ role: locals.role, roles: locals.roles }));
};
