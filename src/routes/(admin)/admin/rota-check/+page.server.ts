// The Schedule check, step A3 (docs/REFERENCE.md "AV rota in the hub"): every place the rota Sheet
// and the hub's av_* tables disagree, from a fresh read of the Sheet. Read only: no action, no
// write, nothing settled. AV leaders with rota.read only (another desk's lead gets a 404).
import { env } from 'cloudflare:workers';
import { avInHub, readAvOverlap } from '#lib/server/av-rota.js';
import { avDifferences, type AvDiff } from '#lib/server/av-check.js';
import { housekeepingPlan, recentHousekeeping } from '#lib/server/av-housekeeping.js';
import { pullSnapshot, scriptRetired } from '#lib/server/sheet.js';
import { requireLead } from '#lib/server/guards.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireLead(locals, 'av', url, 'rota.read');
	depends('rota:data');
	// The Sheet is read now (a few seconds), so the list streams in under the header.
	// Once the script is retired (scriptRetired) the Sheet is never read: nothing to compare.
	const check: Promise<{ ok: boolean; diffs: AvDiff[]; retired?: boolean }> = (async () => {
		if (scriptRetired(env)) return { ok: true, diffs: [], retired: true };
		try {
			return { ok: true, diffs: await avDifferences(env.DB, await pullSnapshot(env)) };
		} catch {
			return { ok: false, diffs: [] };
		}
	})();
	const [overlap, runs, plan] = await Promise.all([
		readAvOverlap(env.DB).catch(() => null),
		recentHousekeeping(env.DB).catch(() => []),
		housekeepingPlan(env.DB).catch(() => null)
	]);
	return {
		overlap,
		runs,
		plan,
		hub: avInHub(env),
		check
	};
};
