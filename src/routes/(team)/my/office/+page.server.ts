// The Daily Office reader (docs/CHAT-NEXT-PLAN.md section 6): Morning Prayer, Noonday Prayer,
// Evening Prayer or Compline from the 1979 Book of Common Prayer (Rite Two, public domain), with
// the day's psalms from its Psalter and the lessons in the NIV (API.Bible's cache). Anyone signed
// in may open it; it is never pushed or offered as a reminder. The office comes from the clock
// unless the link names one. Nothing is written and nothing is counted.
import { env, waitUntil } from 'cloudflare:workers';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { reportVerseView } from '#lib/server/bible-api.js';
import { loadOffice } from '#lib/server/faith.js';
import { OFFICE_NAME, churchHour, officeAt } from '#lib/faith/select.js';
import type { OfficeId } from '#lib/faith/texts.js';
import type { PageServerLoad } from './$types';

const IDS = ['morning', 'noonday', 'evening', 'compline'] as const;

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'volunteer', url);
	const now = new Date();
	const asked = url.searchParams.get('office') as OfficeId | null;
	const id: OfficeId = asked && IDS.includes(asked) ? asked : officeAt(churchHour(now));
	const reading = await loadOffice(env.DB, todayIso(now), id, now);
	for (const l of reading?.lessons ?? [])
		if (l.cached?.fums) waitUntil(reportVerseView(l.cached.fums));
	return {
		id,
		reading,
		offices: IDS.map((o) => ({ id: o, name: OFFICE_NAME[o] }))
	};
};
