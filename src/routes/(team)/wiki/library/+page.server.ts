// The document library for the team (library.read). Coordinator-only documents are read only
// for library.manage. `?q=` searches inside the documents; the chips filter in the browser.
import { env } from 'cloudflare:workers';
import { requireCan } from '#lib/server/guards.js';
import { listGear } from '#lib/server/gear.js';
import { listLibrary, searchLibrary, seesPrivate } from '#lib/server/library.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireCan(locals, 'library.read', url);
	const priv = seesPrivate(locals.roles);
	const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100);
	const [docs, gear, hits] = await Promise.all([
		listLibrary(env.DB, { priv }),
		listGear(env.DB),
		q ? searchLibrary(env.DB, { roles: locals.roles }, q) : null
	]);
	return {
		q,
		docs,
		hits,
		canManage: priv,
		gearNames: Object.fromEntries(gear.map((g) => [g.id, g.name]))
	};
};
