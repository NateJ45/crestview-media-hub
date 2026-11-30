// Everyone under 18, for coordinators (minors.read): who has a guardian contact on file, the
// consent by use, when each turns 18, the supervision prompts, and what the hub enforces.
// No guardian details are loaded here; those are on each person's page.
import { env } from 'cloudflare:workers';
import { CONSENT_SCOPES, minorKey, monthWords } from '#lib/minors.js';
import { listPeople, todayIso } from '#lib/server/db.js';
import { requireCan } from '#lib/server/guards.js';
import { minorsNow, supervisionFor } from '#lib/server/minors.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url, depends }) => {
	requireCan(locals, 'minors.read', url);
	depends('rota:data');
	const today = todayIso();
	const [minors, people, flags] = await Promise.all([
		minorsNow(env.DB, today),
		listPeople(env.DB),
		supervisionFor(env.DB, today)
	]);
	return {
		flags,
		minors: [...minors.values()]
			.map((m) => ({
				person: m.person,
				turns18: m.turns18,
				turns18Words: monthWords(m.turns18),
				guardianOnFile: m.guardianOnFile,
				consent: Object.fromEntries(CONSENT_SCOPES.map((s) => [s, m.consent[s].value])) as Record<
					(typeof CONSENT_SCOPES)[number],
					boolean | null
				>,
				sharing: m.sharing.value,
				// Keyed by rota name: a rename on the Sheet would leave the marker behind.
				onRoster: people.some((p) => minorKey(p.rota) === minorKey(m.person))
			}))
			.sort((a, b) => a.person.localeCompare(b.person))
	};
};
