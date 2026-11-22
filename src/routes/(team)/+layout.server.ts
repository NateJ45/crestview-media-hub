// The team area: anyone signed in from the rota. Not prerendered; never cached.
// `version` lets the layout's live connection notice a rota change it missed.
import { env } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { getMeta } from '#lib/server/db.js';
import { formsInApp } from '#lib/server/forms.js';
import type { LayoutServerLoad } from './$types';

export const prerender = false;

export const load: LayoutServerLoad = async ({ locals, url, setHeaders, depends }) => {
	setHeaders({ 'cache-control': 'private, no-store' });
	const who = requireRole(locals, 'volunteer', url);
	depends('rota:data'); // ROTA_DEP in live.svelte.ts
	const meta = await getMeta(env.DB);
	// FORMS_IN_APP = "on": the in-app check-in, training and problem pages exist and the
	// Google Form links point at them instead (the Google Form stays as a quiet fallback).
	return { ...who, version: meta?.version ?? null, formsInApp: formsInApp(env) };
};
