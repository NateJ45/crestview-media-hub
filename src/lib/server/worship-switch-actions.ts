// The worship switches (step 11: moved from /admin/worship to Switches): the AI reader
// (`worship.ai`), Planning Center and its service types (`worship.planning`), and "Read every
// file again" (`worship.manage`). Each action checks its own capability. Spread into the Switches
// route as `worshipAi`, `pco`, `pcoTypes`, `rereadAll` (`ai` is the search switch's name there),
// and into the old /admin/worship address under its old names (`ai`, ...). Answers keep their old
// shape: `done` on success, `problem` on a refusal.
import { fail } from '@sveltejs/kit';
import type { Actions, RequestEvent } from '@sveltejs/kit';
import { env } from 'cloudflare:workers';
import { addDays, todayIso } from './db.js';
import { requireCan } from './guards.js';
import { setPcoOn, setPcoTypes } from './planning-center.js';
import { orderAiFor, setWorshipAi } from './worship-ai.js';
import { rereadWorshipDocs, WORSHIP_AI_BULK } from './worship-docs.js';

type Who = ReturnType<typeof requireCan>;
const by = (w: Who) => w.rota || w.user.name || 'Leader';

/** The AI reader's switch (worship.ai, admins): its own, apart from the search AI switches. */
async function worshipAi(e: RequestEvent) {
	const w = requireCan(e.locals, 'worship.ai', e.url);
	const on = (await e.request.formData()).get('on') === '1';
	await setWorshipAi(env.DB, on, by(w));
	return { done: on ? 'The AI reader is switched on.' : 'The AI reader is switched off.' };
}

/** Planning Center (worship.planning, admins): the switch. */
async function pco(e: RequestEvent) {
	const w = requireCan(e.locals, 'worship.planning', e.url);
	const on = (await e.request.formData()).get('on') === '1';
	await setPcoOn(env.DB, on, by(w));
	return {
		done: on
			? 'Planning Center is switched on. Plans are read within 10 minutes.'
			: 'Planning Center is switched off. The emailed orders are used again.'
	};
}

/** Planning Center: which type is which service. */
async function pcoTypes(e: RequestEvent) {
	const w = requireCan(e.locals, 'worship.planning', e.url);
	const f = await e.request.formData();
	const pick = (k: string) => {
		const v = f.get(k);
		return typeof v === 'string' && v ? v.slice(0, 24) : null;
	};
	const r = await setPcoTypes(
		env.DB,
		{ traditional: pick('traditional'), contemporary: pick('contemporary') },
		by(w)
	);
	if (r === 'same')
		return fail(400, { problem: 'Pick a different service type for each service.' });
	if (r === 'unknown')
		return fail(400, { problem: 'That service type is not in Planning Center any more.' });
	return { done: 'Saved. The plans are read again within 10 minutes.' };
}

/** "Read every file again" (worship.manage): the last five weeks, within the AI reader's bulk limit. */
async function rereadAll(e: RequestEvent) {
	const w = requireCan(e.locals, 'worship.manage', e.url);
	const n = await rereadWorshipDocs(
		env.DB,
		env.MEDIA,
		addDays(todayIso(), -35),
		by(w),
		new Date(),
		await orderAiFor(env, env.DB, { max: WORSHIP_AI_BULK })
	);
	return { done: n === 1 ? 'One file read again.' : `${n} files read again.` };
}

/** The names Switches uses. */
export const worshipSwitchActions = { worshipAi, pco, pcoTypes, rereadAll } as Actions;

/** The names /admin/worship always had. */
export const oldWorshipSwitchActions = { ai: worshipAi, pco, pcoTypes, rereadAll } as Actions;
