// The bindings the team area's actions need, in one place, so route files stay thin.
import { env } from 'cloudflare:workers';
import { syncFromSheet } from './sync.js';
import type { Deps } from './team-actions.js';

/** Deps for team-actions: D1, the Sheet, and a pull right after a yes so the page is fresh. */
export function teamDeps(): Deps {
	return {
		db: env.DB,
		sheet: env,
		refresh: () => syncFromSheet(env, { force: true, who: 'team-action' })
	};
}
