// Today's reading in full (docs/CHAT-NEXT-PLAN.md section 6): Spurgeon, the week's catechism with
// its proof texts, the crew prayer and the creed of the month, plus the opt-ins (M'Cheyne's plan,
// the Heidelberg Lord's Day, the Daily Office offer) as switches the person turns on and off. The
// texts are public domain and picked by the date; Scripture is the NIV from API.Bible's cache.
// Reads count one FUMS view per passage shown. The person is always the signed-in one.
import { env, waitUntil } from 'cloudflare:workers';
import { fail } from '@sveltejs/kit';
import { requireRole } from '#lib/server/guards.js';
import { todayIso } from '#lib/server/db.js';
import { personKey } from '#lib/server/person-key.js';
import { reportVerseView } from '#lib/server/bible-api.js';
import { FAITH_PREF_KEYS, loadFaith, setFaithPref, type FaithPrefKey } from '#lib/server/faith.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	requireRole(locals, 'volunteer', url);
	const now = new Date();
	const faith = await loadFaith(env.DB, todayIso(now), now, personKey(locals));
	// One count per passage actually drawn with words (never who is reading).
	for (const p of [
		...(faith.sunday?.passages ?? []),
		...(faith.plan ?? []),
		...(faith.catechism?.proofs ?? [])
	])
		if (p.cached?.fums) waitUntil(reportVerseView(p.cached.fums));
	return { faith };
};

export const actions: Actions = {
	// Turn one opt-in on or off, for the signed-in person only (the key comes from a fixed list).
	pref: async ({ locals, request, url }) => {
		requireRole(locals, 'volunteer', url);
		const form = await request.formData();
		const key = String(form.get('key') ?? '') as FaithPrefKey;
		if (!FAITH_PREF_KEYS.includes(key)) return fail(400, { message: 'That is not a choice.' });
		await setFaithPref(env.DB, personKey(locals), key, form.get('on') === '1');
		return { saved: key };
	}
};
