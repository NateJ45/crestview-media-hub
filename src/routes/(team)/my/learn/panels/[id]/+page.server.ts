// A panel trainer (DESIGN.md "Panel trainers"): Explore (with Rotate in 3D inside it) and Find
// it, under the Academy Library, never a tab of its own. Find it is the "Find it on the panel"
// practice drill: the rounds the signed-in person has already played pick which six prompts
// come next. An unknown panel is a plain 404.
import { error } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { personKey } from '#lib/server/person-key.js';
import { drillResults } from '#lib/server/practice.js';
import { panelById } from '#lib/panels/index.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, params }) => {
	requireCan(locals, 'practice.play', url);
	const panel = panelById(params.id);
	if (!panel) error(404, 'Not found');
	const results = await drillResults(env.DB, personKey(locals));
	return {
		panel,
		plays: results.find((r) => r.drill === 'find-on-panel')?.plays ?? 0
	};
};
