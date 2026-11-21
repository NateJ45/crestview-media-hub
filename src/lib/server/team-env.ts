// The bindings the team area's actions need, in one place, so route files stay thin.
import { env } from 'cloudflare:workers';
import { requestPull } from './sync.js';
import type { Deps } from './team-actions.js';

/**
 * Deps for team-actions: D1, the Sheet, and after a yes a request for a fresh pull. The
 * realtime room runs it (a real snapshot takes 10 to 20 s), then every open page refreshes.
 */
export function teamDeps(): Deps {
	return {
		db: env.DB,
		sheet: env,
		refresh: () => requestPull(env, true, 'team-action')
	};
}
