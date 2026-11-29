// The permanent short path on a gear sticker. Signed in: on to that item's page. Signed out:
// to sign-in, then back here. It only redirects: nothing is read from or written to D1, so a
// public visitor learns nothing about the item.
import { error, redirect } from '@sveltejs/kit';
import { GEAR_ID_RE, gearHref } from '#lib/gear.js';
import { requireCan } from '#lib/server/guards.js';
import type { RequestHandler } from './$types';

export const prerender = false;

export const GET: RequestHandler = ({ params, locals, url }) => {
	// Someone may type a code by hand: capitals are fine.
	const id = params.id.toLowerCase();
	if (!GEAR_ID_RE.test(id)) error(404, 'That code does not match any gear.');
	requireCan(locals, 'gear.read', url);
	redirect(303, gearHref(id));
};
