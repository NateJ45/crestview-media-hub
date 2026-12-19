// Needs you is one list since 2026-12-19 (/admin): this address forwards there with its query. The
// actions stay, for a tab left open on an older build: they settle Creative rows exactly as before.
import { redirect } from '@sveltejs/kit';
import { creativeNeedsForward } from '#lib/leader-forwards.js';
import { creativeNeedsActions } from '#lib/server/needs-creative.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	redirect(308, creativeNeedsForward(url));
};

export const actions: Actions = creativeNeedsActions;
