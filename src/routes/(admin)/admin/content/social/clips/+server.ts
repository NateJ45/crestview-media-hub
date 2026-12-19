// The clip OK moved to /admin/clips (flow audit round 2) and then to Church overview's "Clips to OK"
// (step 11). This address sits under Content's content.list guard, which the church staff and the
// pastor do not hold; a +server route runs no layout load, so old links, bookmarks and emails still
// land for them. It forwards straight to the new place: Church overview for whoever may open it,
// else the Social desk (the Creative leader). The page it lands on checks who may be there.
import { redirect } from '@sveltejs/kit';
import { can } from '#lib/capabilities.js';
import { clipsForward } from '#lib/leader-forwards.js';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url, locals }) =>
	redirect(308, clipsForward(url, can(locals.roles ?? [], 'staff.overview')));
